import { create } from 'zustand';
import type { HubItemId, RoomId } from '@economy/types';

export type AppScreen =
  | 'splash'
  | 'table'
  | 'journey'
  | 'settings'
  | 'themes'
  | 'rewards'
  | 'wheel'
  | 'faces'
  | 'backs'
  | 'chips'
  | 'membership'
  | 'houseRules'
  | 'handRankings'
  | 'phase2Preview';

export type AppModal =
  | 'none'
  | 'menuHub'
  | 'tableSetup'
  | 'profile'
  | 'outOfChips'
  | 'rebuy'
  | 'tournamentPodium'
  | 'syncConflict';

export type ReducedMotionMode = 'system' | 'on' | 'off';

export interface UiStoreState {
  screen: AppScreen;
  previousScreen: AppScreen | null;
  modal: AppModal;
  setupRoomId: RoomId;
  phase2PreviewItem: HubItemId | null;
  systemReduceMotion: boolean;
  toastMessage: string | null;

  navigate: (screen: AppScreen) => void;
  goBack: () => void;
  openModal: (modal: AppModal) => void;
  openTableSetup: (roomId: RoomId) => void;
  openPhase2Preview: (item: HubItemId) => void;
  closeModal: () => void;
  setSystemReduceMotion: (enabled: boolean) => void;
  showToast: (message: string) => void;
  clearToast: () => void;
}

const INITIAL_UI_STATE = {
  screen: 'splash' as AppScreen,
  previousScreen: null as AppScreen | null,
  modal: 'none' as AppModal,
  setupRoomId: 'kitchen_table' as RoomId,
  phase2PreviewItem: null as HubItemId | null,
  systemReduceMotion: false,
  toastMessage: null as string | null,
};

export function getEffectiveReducedMotion(
  systemReduceMotion: boolean,
  mode: ReducedMotionMode,
): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return systemReduceMotion;
}

export const useUiStore = create<UiStoreState>((set, get) => ({
  ...INITIAL_UI_STATE,

  navigate: (screen) => {
    const current = get().screen;
    if (current === screen) {
      set({ modal: 'none' });
      return;
    }
    set({
      previousScreen: current,
      screen,
      modal: 'none',
    });
  },

  goBack: () => {
    const { previousScreen, screen } = get();
    if (previousScreen && previousScreen !== screen) {
      set({
        screen: previousScreen,
        previousScreen: null,
        modal: 'none',
      });
      return;
    }
    set({
      screen: screen === 'splash' ? 'splash' : 'table',
      previousScreen: null,
      modal: 'none',
    });
  },

  openModal: (modal) => {
    set({ modal });
  },

  openTableSetup: (roomId) => {
    set({
      setupRoomId: roomId,
      modal: 'tableSetup',
    });
  },

  openPhase2Preview: (item) => {
    const current = get().screen;
    set({
      previousScreen: current === 'phase2Preview' ? get().previousScreen : current,
      screen: 'phase2Preview',
      phase2PreviewItem: item,
      modal: 'none',
    });
  },

  closeModal: () => {
    set({ modal: 'none' });
  },

  setSystemReduceMotion: (enabled) => {
    set({ systemReduceMotion: enabled });
  },

  showToast: (message) => {
    set({ toastMessage: message });
  },

  clearToast: () => {
    set({ toastMessage: null });
  },
}));

export function resetUiStoreForTest(): void {
  useUiStore.setState({ ...INITIAL_UI_STATE });
}
