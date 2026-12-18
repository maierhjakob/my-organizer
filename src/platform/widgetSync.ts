import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { i18n as I18n } from 'i18next';
import { todayIso } from '../domain/week';
import type { OrganizerStore } from '../store/organizerStore';
import { buildWidgetSnapshot, type DeepLink, parseDeepLink } from './widgetSnapshot';

/** Native side: android/app/src/main/java/at/jakob/myorganizer/widget/WidgetBridgePlugin.java */
interface WidgetBridgePlugin {
  update(options: { snapshot: string }): Promise<void>;
  consumeActions(): Promise<{ actions: Array<{ type: 'toggleDone'; todoId: string }> }>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');

export const widgetSupported = Capacitor.getPlatform() === 'android';

/** Applies "done" ticks made in the widget while the app was not running. */
async function applyWidgetActions(store: OrganizerStore) {
  const { actions } = await WidgetBridge.consumeActions();
  for (const action of actions) {
    const todo = store.getState().todos[action.todoId];
    if (action.type === 'toggleDone' && todo && !todo.done) {
      await store.getState().toggleDone(todo.id);
    }
  }
}

/**
 * Keeps the Android widget in sync with the store: applies pending widget actions, then
 * pushes a snapshot after every change (debounced) and when the app returns to the foreground.
 */
export async function startWidgetSync(store: OrganizerStore, i18n: I18n): Promise<void> {
  if (!widgetSupported) return;

  const push = () => {
    const snapshot = buildWidgetSnapshot(store.getState(), todayIso(), i18n.language, {
      week: i18n.t('widget.week'),
      today: i18n.t('board.today'),
      overdueSince: i18n.t('widget.overdueSince'),
      empty: i18n.t('widget.empty'),
      more: i18n.t('widget.more'),
      noLists: i18n.t('widget.noLists'),
    });
    void WidgetBridge.update({ snapshot: JSON.stringify(snapshot) });
  };

  try {
    await applyWidgetActions(store);
  } catch (e) {
    console.warn('Widget actions could not be applied', e);
  }
  push();

  let timer: ReturnType<typeof setTimeout> | undefined;
  store.subscribe((state, prev) => {
    if (state.todos === prev.todos && state.lists === prev.lists && state.tags === prev.tags)
      return;
    clearTimeout(timer);
    timer = setTimeout(push, 400);
  });

  await App.addListener('resume', async () => {
    await applyWidgetActions(store).catch((e) => console.warn(e));
    push();
  });
}

type DeepLinkHandler = (link: DeepLink) => void;
let deepLinkHandler: DeepLinkHandler | null = null;
let pendingLink: DeepLink | null = null;

/** Registers the UI's handler; a link that arrived before (cold start) is delivered now. */
export function setDeepLinkHandler(handler: DeepLinkHandler | null) {
  deepLinkHandler = handler;
  if (handler && pendingLink) {
    handler(pendingLink);
    pendingLink = null;
  }
}

function dispatch(url: string) {
  const link = parseDeepLink(url);
  if (!link) return;
  if (deepLinkHandler) deepLinkHandler(link);
  else pendingLink = link;
}

/** Listens for widget deep links (myorganizer://…), including the one that launched the app. */
export async function startDeepLinks(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await App.addListener('appUrlOpen', ({ url }) => dispatch(url));
  const launch = await App.getLaunchUrl();
  if (launch?.url) dispatch(launch.url);
}
