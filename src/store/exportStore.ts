import { create } from 'zustand';
import { ExportProgressState, ExportSettings } from '../types/export';

interface ExportStoreState {
  isOpen: boolean;
  settings: ExportSettings;
  progress: ExportProgressState;
  cancelRequested: boolean;

  // Actions
  openExportModal: () => void;
  closeExportModal: () => void;
  setSettings: (settings: Partial<ExportSettings>) => void;
  setProgress: (progress: Partial<ExportProgressState>) => void;
  resetProgress: () => void;
  requestCancel: () => void;
}

const defaultSettings: ExportSettings = {
  resolution: '1080p',
  fps: 30,
  quality: 'high',
  format: 'mp4',
  aspectRatio: '9:16',
  burnSubtitles: true,
  exportMode: 'active_clip',
};

const initialProgress: ExportProgressState = {
  isExporting: false,
  progress: 0,
  statusText: 'Ready to export',
};

export const useExportStore = create<ExportStoreState>((set) => ({
  isOpen: false,
  settings: defaultSettings,
  progress: initialProgress,
  cancelRequested: false,

  openExportModal: () => set({ isOpen: true, cancelRequested: false }),
  closeExportModal: () => set({ isOpen: false }),

  setSettings: (settingsUpdates) => {
    set((state) => ({
      settings: { ...state.settings, ...settingsUpdates },
    }));
  },

  setProgress: (progressUpdates) => {
    set((state) => ({
      progress: { ...state.progress, ...progressUpdates },
    }));
  },

  resetProgress: () => {
    set({
      progress: initialProgress,
      cancelRequested: false,
    });
  },

  requestCancel: () => set({ cancelRequested: true }),
}));
