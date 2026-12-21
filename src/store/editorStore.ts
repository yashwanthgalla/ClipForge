import { create } from 'zustand';
import {
  AspectRatioType,
  CropKeyframe,
  CropRect,
  TextOverlay,
  VideoEffects,
  VideoMetadata,
} from '../types/video';
import { EditorTool, SafeZoneType, AIHighlight } from '../types/editor';
import { clampCropToVideo, computeInitialCrop } from '../utils/aspectRatioUtils';
import { interpolateCropAtTime } from '../utils/cropUtils';
import { revokeAllManagedObjectURLs } from '../utils/memoryUtils';

interface HistoryState {
  crop: CropRect;
  keyframes: CropKeyframe[];
  effects: VideoEffects;
  aspectRatio: AspectRatioType;
}

interface EditorState {
  video: VideoMetadata | null;
  activeTool: EditorTool;
  aspectRatio: AspectRatioType;
  crop: CropRect;
  keyframes: CropKeyframe[];
  currentTime: number;
  isPlaying: boolean;
  playbackRate: number;
  volume: number;
  isMuted: boolean;
  safeZone: SafeZoneType;
  previewMode: 'split' | 'portrait' | 'original';
  effects: VideoEffects;
  textOverlays: TextOverlay[];
  aiFaceTrackingActive: boolean;
  aiHighlights: AIHighlight[];
  isProcessingAI: boolean;
  aiStatusText: string;

  // History for Undo/Redo
  history: HistoryState[];
  historyIndex: number;

  // Actions
  setVideo: (video: VideoMetadata | null) => void;
  setActiveTool: (tool: EditorTool) => void;
  setAspectRatio: (ratio: AspectRatioType) => void;
  setCrop: (crop: Partial<CropRect>, pushToHistory?: boolean) => void;
  resetCrop: () => void;
  centerCrop: () => void;
  setCurrentTime: (time: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setSafeZone: (safeZone: SafeZoneType) => void;
  setPreviewMode: (mode: 'split' | 'portrait' | 'original') => void;
  setEffects: (effects: Partial<VideoEffects>) => void;
  addTextOverlay: (text: Partial<TextOverlay>) => void;
  updateTextOverlay: (id: string, text: Partial<TextOverlay>) => void;
  removeTextOverlay: (id: string) => void;
  addCropKeyframe: (time: number, crop?: CropRect) => void;
  removeCropKeyframe: (id: string) => void;
  setAIFaceTracking: (active: boolean) => void;
  setAIHighlights: (highlights: AIHighlight[]) => void;
  setIsProcessingAI: (processing: boolean, status?: string) => void;
  
  // Undo/Redo
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Reset all
  resetEditor: () => void;
}

const defaultEffects: VideoEffects = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  blur: 0,
  vignette: 0,
  filterPreset: 'none',
  rotation: 0,
  flipHorizontal: false,
  flipVertical: false,
  backgroundMode: 'fill',
  backgroundColor: '#000000',
};

const defaultCrop: CropRect = {
  x: 0,
  y: 0,
  width: 720,
  height: 1280,
  zoom: 1.0,
  rotation: 0,
};

export const useEditorStore = create<EditorState>((set, get) => ({
  video: null,
  activeTool: 'media',
  aspectRatio: '9:16',
  crop: defaultCrop,
  keyframes: [],
  currentTime: 0,
  isPlaying: false,
  playbackRate: 1,
  volume: 1,
  isMuted: false,
  safeZone: 'none',
  previewMode: 'split',
  effects: defaultEffects,
  textOverlays: [],
  aiFaceTrackingActive: false,
  aiHighlights: [],
  isProcessingAI: false,
  aiStatusText: '',

  history: [],
  historyIndex: -1,

  setVideo: (video) => {
    if (!video) {
      revokeAllManagedObjectURLs();
      set({
        video: null,
        crop: defaultCrop,
        keyframes: [],
        currentTime: 0,
        isPlaying: false,
        history: [],
        historyIndex: -1,
        aiHighlights: [],
      });
      return;
    }

    const initialCrop = computeInitialCrop(video.width, video.height, get().aspectRatio, get().effects.rotation);
    set({
      video,
      crop: initialCrop,
      keyframes: [],
      currentTime: 0,
      isPlaying: false,
      history: [{
        crop: initialCrop,
        keyframes: [],
        effects: defaultEffects,
        aspectRatio: get().aspectRatio,
      }],
      historyIndex: 0,
    });
  },

  setActiveTool: (tool) => set({ activeTool: tool }),

  setAspectRatio: (aspectRatio) => {
    const { video } = get();
    if (!video) {
      set({ aspectRatio });
      return;
    }
    const newCrop = computeInitialCrop(video.width, video.height, aspectRatio, get().effects.rotation);
    set((state) => ({
      aspectRatio,
      crop: newCrop,
      history: [
        ...state.history.slice(0, state.historyIndex + 1),
        { crop: newCrop, keyframes: state.keyframes, effects: state.effects, aspectRatio }
      ],
      historyIndex: state.historyIndex + 1,
    }));
  },

  setCrop: (newCropData, pushToHistory = false) => {
    const { video, crop, keyframes, effects, aspectRatio } = get();
    const updated = { ...crop, ...newCropData };
    const clamped = video ? clampCropToVideo(updated, video.width, video.height) : updated;

    if (pushToHistory) {
      set((state) => ({
        crop: clamped,
        history: [
          ...state.history.slice(0, state.historyIndex + 1),
          { crop: clamped, keyframes, effects, aspectRatio }
        ],
        historyIndex: state.historyIndex + 1,
      }));
    } else {
      set({ crop: clamped });
    }
  },

  resetCrop: () => {
    const { video, aspectRatio } = get();
    if (!video) return;
    const initial = computeInitialCrop(video.width, video.height, aspectRatio, get().effects.rotation);
    get().setCrop(initial, true);
  },

  centerCrop: () => {
    const { video, crop } = get();
    if (!video) return;
    const x = Math.round((video.width - crop.width) / 2);
    const y = Math.round((video.height - crop.height) / 2);
    get().setCrop({ x, y }, true);
  },

  setCurrentTime: (currentTime) => {
    const { keyframes, crop } = get();
    // If there are keyframes, update the active crop based on interpolated keyframe position
    if (keyframes.length > 0) {
      const interpolated = interpolateCropAtTime(keyframes, currentTime, crop);
      set({ currentTime, crop: interpolated });
    } else {
      set({ currentTime });
    }
  },

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setPlaybackRate: (playbackRate) => set({ playbackRate }),
  setSafeZone: (safeZone) => set({ safeZone }),
  setPreviewMode: (previewMode) => set({ previewMode }),

  setEffects: (newEffects) => {
    set((state) => {
      const effects = { ...state.effects, ...newEffects };
      const { video, aspectRatio } = state;
      if (!video || effects.rotation === state.effects.rotation) return { effects };
      const crop = computeInitialCrop(video.width, video.height, aspectRatio, effects.rotation);
      return { effects, crop };
    });
  },

  addTextOverlay: (overlayData) => {
    const newOverlay: TextOverlay = {
      id: 'txt_' + Math.random().toString(36).substring(2, 9),
      text: overlayData.text || 'Add Text Here',
      x: overlayData.x ?? 50,
      y: overlayData.y ?? 20,
      fontSize: overlayData.fontSize ?? 28,
      fontFamily: overlayData.fontFamily ?? 'Inter, sans-serif',
      fontWeight: overlayData.fontWeight ?? 'bold',
      color: overlayData.color ?? '#ffffff',
      backgroundColor: overlayData.backgroundColor ?? 'rgba(0,0,0,0.6)',
      padding: overlayData.padding ?? 8,
      borderRadius: overlayData.borderRadius ?? 6,
      opacity: overlayData.opacity ?? 1,
      startTime: overlayData.startTime ?? 0,
      endTime: overlayData.endTime ?? (get().video?.duration || 10),
    };
    set((state) => ({ textOverlays: [...state.textOverlays, newOverlay] }));
  },

  updateTextOverlay: (id, data) => {
    set((state) => ({
      textOverlays: state.textOverlays.map((t) => (t.id === id ? { ...t, ...data } : t)),
    }));
  },

  removeTextOverlay: (id) => {
    set((state) => ({
      textOverlays: state.textOverlays.filter((t) => t.id !== id),
    }));
  },

  addCropKeyframe: (time, crop) => {
    const currentCrop = crop || get().crop;
    const newKf: CropKeyframe = {
      id: 'kf_' + Math.random().toString(36).substring(2, 9),
      time,
      crop: { ...currentCrop },
    };
    set((state) => {
      // Remove any existing keyframe at almost the same timestamp
      const filtered = state.keyframes.filter((k) => Math.abs(k.time - time) > 0.05);
      const updated = [...filtered, newKf].sort((a, b) => a.time - b.time);
      return { keyframes: updated };
    });
  },

  removeCropKeyframe: (id) => {
    set((state) => ({
      keyframes: state.keyframes.filter((k) => k.id !== id),
    }));
  },

  setAIFaceTracking: (active) => set({ aiFaceTrackingActive: active }),
  setAIHighlights: (highlights) => set({ aiHighlights: highlights }),
  setIsProcessingAI: (isProcessingAI, aiStatusText = '') =>
    set({ isProcessingAI, aiStatusText }),

  undo: () => {
    const { historyIndex, history } = get();
    if (historyIndex > 0) {
      const prev = history[historyIndex - 1];
      set({
        crop: prev.crop,
        keyframes: prev.keyframes,
        effects: prev.effects,
        aspectRatio: prev.aspectRatio,
        historyIndex: historyIndex - 1,
      });
    }
  },

  redo: () => {
    const { historyIndex, history } = get();
    if (historyIndex < history.length - 1) {
      const next = history[historyIndex + 1];
      set({
        crop: next.crop,
        keyframes: next.keyframes,
        effects: next.effects,
        aspectRatio: next.aspectRatio,
        historyIndex: historyIndex + 1,
      });
    }
  },

  canUndo: () => get().historyIndex > 0,
  canRedo: () => get().historyIndex < get().history.length - 1,

  resetEditor: () => {
    revokeAllManagedObjectURLs();
    set({
      video: null,
      activeTool: 'media',
      aspectRatio: '9:16',
      crop: defaultCrop,
      keyframes: [],
      currentTime: 0,
      isPlaying: false,
      effects: defaultEffects,
      textOverlays: [],
      aiFaceTrackingActive: false,
      aiHighlights: [],
      isProcessingAI: false,
      history: [],
      historyIndex: -1,
    });
  },
}));
