import { create } from 'zustand';

export type ThemePref = 'paper' | 'night' | 'system';

type UiState = {
  themePref: ThemePref;
  setThemePref: (pref: ThemePref) => void;
};

// shortcut: theme preference is in-memory only; persist it with the settings table in M2.
export const useUiStore = create<UiState>((set) => ({
  themePref: 'system',
  setThemePref: (themePref) => set({ themePref }),
}));
