import { create } from 'zustand';

export type ThemePref = 'paper' | 'night' | 'system';

type UiState = {
  themePref: ThemePref;
  /** false until the stored theme has been applied once; the splash stays up until then */
  themeLoaded: boolean;
  setThemePref: (pref: ThemePref) => void;
};

// Mirror of the `theme` setting (the DB is the source of truth; the root layout syncs it in).
export const useUiStore = create<UiState>((set) => ({
  themePref: 'system',
  themeLoaded: false,
  setThemePref: (themePref) => set({ themePref, themeLoaded: true }),
}));
