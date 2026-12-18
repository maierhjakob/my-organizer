import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useSyncExternalStore } from 'react';

/** User setting: follow the system, or force light/dark. */
export type ThemePref = 'system' | 'light' | 'dark';
export const THEME_PREFS: readonly ThemePref[] = ['system', 'light', 'dark'];

const KEY = 'myorganizer.theme';
const BG = { light: '#fcf9f6', dark: '#12162a' } as const;
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

export function getThemePref(): ThemePref {
  const value = localStorage.getItem(KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

function resolved(pref: ThemePref): 'light' | 'dark' {
  if (pref !== 'system') return pref;
  return systemDark().matches ? 'dark' : 'light';
}

/** Applies the theme to the page, the browser chrome and the Android status bar. */
function apply() {
  const theme = resolved(getThemePref());
  document.documentElement.dataset.theme = theme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = BG[theme];
  }
  if (Capacitor.isNativePlatform()) {
    // Style.Dark = light icons for a dark background.
    void StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
  }
}

export function setThemePref(pref: ThemePref) {
  if (pref === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, pref);
  apply();
  for (const listener of listeners) listener();
}

/** Call once before the first render (avoids a flash of the wrong theme). */
export function initTheme() {
  apply();
  systemDark().addEventListener('change', () => {
    if (getThemePref() === 'system') apply();
  });
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getThemePref);
}
