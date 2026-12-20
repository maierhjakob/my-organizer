import { DndContext, DragOverlay } from '@dnd-kit/core';
import { IonContent, IonHeader, IonIcon, IonPage } from '@ionic/react';
import {
  addOutline,
  chevronBackOutline,
  chevronForwardOutline,
  settingsOutline,
} from 'ionicons/icons';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buildBoard } from '../../domain/board';
import type { IsoDate, Todo } from '../../domain/types';
import { todayIso, visibleWeeks, type WeekInfo, weekStartOf } from '../../domain/week';
import { useDateFormat } from '../../hooks/useDateFormat';
import { useToday } from '../../hooks/useToday';
import { setDeepLinkHandler } from '../../platform/widgetSync';
import { useOrganizer, useOrganizerStore } from '../../store/StoreContext';
import { ListSwitcher } from '../lists/ListSwitcher';
import { useSortedLists } from '../lists/useSortedLists';
import { SettingsModal } from '../settings/SettingsModal';
import { TagFilter } from '../tags/TagFilter';
import { QuickAdd } from '../todo/QuickAdd';
import { TodoCard } from '../todo/TodoCard';
import { type EditTarget, TodoEditModal } from '../todo/TodoEditModal';
import { Column } from './Column';
import { BACKLOG_COLUMN, type Columns, weekColumnId } from './dragModel';
import { JoinBanner } from './JoinBanner';
import { SyncBanner } from './SyncBanner';
import { useBoardDnd } from './useBoardDnd';

const FILTER_STORAGE_KEY = 'myorganizer.tagFilter';
const ACTIVE_LIST_STORAGE_KEY = 'myorganizer.activeList';

function loadFilter(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function BoardPage() {
  const { t } = useTranslation();
  const formatDay = useDateFormat();
  const today = useToday();
  const todos = useOrganizer((s) => s.todos);
  const tags = useOrganizer((s) => s.tags);
  const toggleDone = useOrganizer((s) => s.toggleDone);
  const organizerStore = useOrganizerStore();

  const [weekOffset, setWeekOffset] = useState(0);
  const [filter, setFilter] = useState<string[]>(loadFilter);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // The selected list; falls back to the first list if it was deleted.
  const lists = useSortedLists();
  const [storedListId, setStoredListId] = useState(
    () => localStorage.getItem(ACTIVE_LIST_STORAGE_KEY) ?? '',
  );
  const activeList = lists.find((l) => l.id === storedListId) ?? lists[0];
  const activeListId = activeList?.id ?? '';
  // The list colour is the app's accent. Set on the root so dialogs (rendered outside
  // the page) use it too.
  const accent = activeList?.color;
  useEffect(() => {
    if (accent) document.documentElement.style.setProperty('--accent', accent);
  }, [accent]);

  const selectList = (id: string) => {
    setStoredListId(id);
    localStorage.setItem(ACTIVE_LIST_STORAGE_KEY, id);
  };

  // Links from the Android widget: "+" opens a new todo, a tapped todo opens its dialog.
  useEffect(() => {
    setDeepLinkHandler((link) => {
      const { todos: current, lists: currentLists } = organizerStore.getState();
      if (link.kind === 'new') {
        const listId = link.listId && link.listId in currentLists ? link.listId : activeListId;
        selectList(listId);
        setEditTarget({ mode: 'create', date: todayIso(), listId, tagIds: [] });
      } else if (link.kind === 'list') {
        // Widget "open app" button: show the list the widget displays.
        if (link.id in currentLists) selectList(link.id);
      } else {
        const todo = current[link.id];
        if (!todo) return;
        selectList(todo.listId);
        setEditTarget({ mode: 'edit', id: todo.id });
      }
    });
    return () => setDeepLinkHandler(null);
  });

  // Drop filter entries for tags that no longer exist.
  const activeFilter = useMemo(() => filter.filter((id) => id in tags), [filter, tags]);
  useEffect(() => {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(activeFilter));
  }, [activeFilter]);

  const currentWeek = weekStartOf(today);
  const weeks = useMemo(() => visibleWeeks(today, weekOffset), [today, weekOffset]);
  const board = useMemo(
    () => buildBoard(Object.values(todos), today, { listId: activeListId, tagIds: activeFilter }),
    [todos, today, activeListId, activeFilter],
  );

  const baseColumns = useMemo(() => {
    const cols: Columns = { [BACKLOG_COLUMN]: board.backlog.map((todo) => todo.id) };
    for (const week of weeks) {
      cols[weekColumnId(week.start)] = (board.byWeek.get(week.start) ?? []).map((todo) => todo.id);
    }
    return cols;
  }, [board, weeks]);

  const { columns, activeId, dndContextProps } = useBoardDnd(baseColumns);
  const todosOf = (columnId: string): Todo[] =>
    (columns[columnId] ?? []).map((id) => todos[id]).filter((todo): todo is Todo => !!todo);

  const openCreate = (date: IsoDate | null) =>
    setEditTarget({ mode: 'create', date, listId: activeListId, tagIds: activeFilter });
  const openEdit = (id: string) => setEditTarget({ mode: 'edit', id });

  const renderColumn = (
    columnId: string,
    header: ReactNode,
    onAdd: () => void,
    className?: string,
  ) => (
    <Column
      key={columnId}
      columnId={columnId}
      header={header}
      todos={todosOf(columnId)}
      tags={tags}
      today={today}
      activeId={activeId}
      className={className}
      onAdd={onAdd}
      onToggleDone={(id) => void toggleDone(id)}
      onOpen={openEdit}
    />
  );

  const renderWeek = (week: WeekInfo) => {
    const isCurrent = week.start === currentWeek;
    const isPast = week.start < currentWeek;
    const header = (
      <span className="column-title">
        <span className="column-title__main">
          {t('board.week', { number: week.weekNumber })}
          {isCurrent && <span className="badge">{t('board.thisWeek')}</span>}
        </span>
        <span className="column-title__sub">
          {formatDay(week.start, 'd.M.')} – {formatDay(week.end, 'd.M.')}
        </span>
      </span>
    );
    const className = ['column--week', isCurrent && 'column--current', isPast && 'column--past']
      .filter(Boolean)
      .join(' ');
    // New todos from the week's "+": today in the current week, otherwise its Monday.
    return renderColumn(
      weekColumnId(week.start),
      header,
      () => openCreate(isCurrent ? today : week.start),
      className,
    );
  };

  const activeTodo = activeId ? todos[activeId] : undefined;

  return (
    <IonPage className="app-page">
      <IonHeader className="app-header ion-no-border">
        <div className="app-header__top">
          <div className="hello">
            <div className="hello__eyebrow">{formatDay(today, 'EEEE, d. MMMM')}</div>
            <h1 className="hello__title">
              {t('board.headlinePrefix')} <em>{t('board.headlineAccent')}</em>
            </h1>
          </div>
          <div className="header-actions">
            <div className="list-switcher--top">
              <ListSwitcher activeListId={activeListId} onChange={selectList} />
            </div>
            <div className="week-nav">
              <button
                type="button"
                className="icon-btn"
                aria-label={t('board.previous')}
                title={t('board.previous')}
                onClick={() => setWeekOffset((o) => o - 1)}
              >
                <IonIcon icon={chevronBackOutline} />
              </button>
              {weekOffset !== 0 && (
                <button type="button" className="text-btn" onClick={() => setWeekOffset(0)}>
                  {t('board.today')}
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label={t('board.next')}
                title={t('board.next')}
                onClick={() => setWeekOffset((o) => o + 1)}
              >
                <IonIcon icon={chevronForwardOutline} />
              </button>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('settings.title')}
              title={t('settings.title')}
              onClick={() => setSettingsOpen(true)}
            >
              <IonIcon icon={settingsOutline} />
            </button>
          </div>
        </div>
        <div
          className={`app-header__bar${Object.keys(tags).length === 0 ? ' app-header__bar--no-tags' : ''}`}
        >
          <QuickAdd today={today} listId={activeListId} tagIds={activeFilter} />
          <TagFilter selected={activeFilter} onChange={setFilter} />
        </div>
        <SyncBanner />
        <JoinBanner />
      </IonHeader>

      <IonContent scrollY={false}>
        <DndContext {...dndContextProps}>
          <div className="board">
            {weeks.map(renderWeek)}
            {renderColumn(
              BACKLOG_COLUMN,
              <span className="column-title">
                <span className="column-title__main">{t('board.backlog')}</span>
                <span className="column-title__sub">{t('board.backlogHint')}</span>
              </span>,
              () => openCreate(null),
              'column--backlog',
            )}
          </div>
          <DragOverlay>
            {activeTodo && <TodoCard todo={activeTodo} tags={tags} today={today} overlay />}
          </DragOverlay>
        </DndContext>
      </IonContent>

      {/* Phone: floating bar with the list switcher and a big "+". */}
      <nav className="bottom-bar" aria-label={t('lists.switch')}>
        <ListSwitcher activeListId={activeListId} onChange={selectList} />
        <button
          type="button"
          className="fab"
          aria-label={t('todo.new')}
          onClick={() => openCreate(today)}
        >
          <IonIcon icon={addOutline} />
        </button>
      </nav>

      <TodoEditModal target={editTarget} today={today} onClose={() => setEditTarget(null)} />
      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </IonPage>
  );
}
