import { create } from 'zustand';
import { CaptionPreset, CaptionStyle, SubtitleItem } from '../types/captions';

export const CAPTION_PRESETS: Record<CaptionPreset, Partial<CaptionStyle>> = {
  classic: {
    preset: 'classic',
    fontFamily: 'Inter, sans-serif',
    fontSize: 28,
    fontWeight: '700',
    textColor: '#ffffff',
    highlightColor: '#facc15',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    outlineColor: '#000000',
    outlineWidth: 2,
    shadowColor: 'rgba(0,0,0,0.8)',
    shadowBlur: 4,
    position: 'bottom',
    yOffset: 75,
    animation: 'none',
    uppercase: false,
  },
  bold: {
    preset: 'bold',
    fontFamily: 'Impact, Arial Black, sans-serif',
    fontSize: 34,
    fontWeight: '900',
    textColor: '#fef08a',
    highlightColor: '#f43f5e',
    backgroundColor: 'transparent',
    outlineColor: '#000000',
    outlineWidth: 6,
    shadowColor: '#000000',
    shadowBlur: 10,
    position: 'middle',
    yOffset: 65,
    animation: 'pop',
    uppercase: true,
  },
  karaoke: {
    preset: 'karaoke',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 32,
    fontWeight: '800',
    textColor: '#ffffff',
    highlightColor: '#38bdf8',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    outlineColor: '#0369a1',
    outlineWidth: 3,
    shadowColor: '#0284c7',
    shadowBlur: 8,
    position: 'bottom',
    yOffset: 72,
    animation: 'karaoke',
    uppercase: true,
  },
  minimal: {
    preset: 'minimal',
    fontFamily: 'system-ui, sans-serif',
    fontSize: 24,
    fontWeight: '600',
    textColor: '#f8fafc',
    highlightColor: '#38bdf8',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    outlineColor: 'transparent',
    outlineWidth: 0,
    shadowColor: 'transparent',
    shadowBlur: 0,
    position: 'bottom',
    yOffset: 80,
    animation: 'fade',
    uppercase: false,
  },
  social: {
    preset: 'social',
    fontFamily: 'Montserrat, system-ui, sans-serif',
    fontSize: 36,
    fontWeight: '900',
    textColor: '#ffffff',
    highlightColor: '#22c55e',
    backgroundColor: 'rgba(0,0,0,0.85)',
    outlineColor: '#16a34a',
    outlineWidth: 4,
    shadowColor: 'rgba(0,0,0,0.9)',
    shadowBlur: 12,
    position: 'middle',
    yOffset: 60,
    animation: 'pop',
    uppercase: true,
  },
};

const defaultStyle: CaptionStyle = {
  preset: 'karaoke',
  fontFamily: 'Inter, sans-serif',
  fontSize: 32,
  fontWeight: '800',
  textColor: '#ffffff',
  highlightColor: '#facc15',
  backgroundColor: 'rgba(0, 0, 0, 0.75)',
  outlineColor: '#000000',
  outlineWidth: 3,
  shadowColor: 'rgba(0,0,0,0.8)',
  shadowBlur: 6,
  position: 'bottom',
  yOffset: 72,
  animation: 'karaoke',
  uppercase: true,
};

interface CaptionsState {
  subtitles: SubtitleItem[];
  style: CaptionStyle;
  selectedSubtitleId: string | null;
  enabled: boolean;

  // Actions
  setEnabled: (enabled: boolean) => void;
  setSubtitles: (subtitles: SubtitleItem[]) => void;
  addSubtitle: (start: number, end: number, text: string) => void;
  updateSubtitle: (id: string, updates: Partial<SubtitleItem>) => void;
  deleteSubtitle: (id: string) => void;
  setSelectedSubtitleId: (id: string | null) => void;
  setStyle: (style: Partial<CaptionStyle>) => void;
  applyPreset: (preset: CaptionPreset) => void;
  resetCaptions: () => void;
}

export const useCaptionsStore = create<CaptionsState>((set) => ({
  subtitles: [
    {
      id: 'sub_1',
      start: 0.5,
      end: 3.2,
      text: 'Transform your long videos into viral shorts!',
      words: [
        { word: 'Transform', start: 0.5, end: 1.0 },
        { word: 'your', start: 1.0, end: 1.3 },
        { word: 'long', start: 1.3, end: 1.7 },
        { word: 'videos', start: 1.7, end: 2.2 },
        { word: 'into', start: 2.2, end: 2.5 },
        { word: 'viral', start: 2.5, end: 2.8 },
        { word: 'shorts!', start: 2.8, end: 3.2 },
      ],
    },
    {
      id: 'sub_2',
      start: 3.5,
      end: 6.8,
      text: 'AI auto-reframing keeps the subject perfectly centered.',
      words: [
        { word: 'AI', start: 3.5, end: 3.8 },
        { word: 'auto-reframing', start: 3.8, end: 4.8 },
        { word: 'keeps', start: 4.8, end: 5.2 },
        { word: 'the', start: 5.2, end: 5.4 },
        { word: 'subject', start: 5.4, end: 5.9 },
        { word: 'perfect', start: 5.9, end: 6.3 },
        { word: 'always.', start: 6.3, end: 6.8 },
      ],
    },
    {
      id: 'sub_3',
      start: 7.0,
      end: 9.8,
      text: 'Export directly in the browser with high speed.',
      words: [
        { word: 'Export', start: 7.0, end: 7.5 },
        { word: 'directly', start: 7.5, end: 8.1 },
        { word: 'in', start: 8.1, end: 8.3 },
        { word: 'browser', start: 8.3, end: 8.8 },
        { word: 'with', start: 8.8, end: 9.1 },
        { word: 'speed!', start: 9.1, end: 9.8 },
      ],
    },
  ],
  style: defaultStyle,
  selectedSubtitleId: null,
  enabled: true,

  setEnabled: (enabled) => set({ enabled }),
  setSubtitles: (subtitles) => set({ subtitles }),

  addSubtitle: (start, end, text) => {
    const newId = 'sub_' + Math.random().toString(36).substring(2, 9);
    const words = text
      .split(' ')
      .filter(Boolean)
      .map((word, idx, arr) => {
        const step = (end - start) / arr.length;
        return {
          word,
          start: start + idx * step,
          end: start + (idx + 1) * step,
        };
      });

    set((state) => ({
      subtitles: [...state.subtitles, { id: newId, start, end, text, words }].sort(
        (a, b) => a.start - b.start
      ),
      selectedSubtitleId: newId,
    }));
  },

  updateSubtitle: (id, updates) => {
    set((state) => ({
      subtitles: state.subtitles.map((sub) => {
        if (sub.id !== id) return sub;
        const updated = { ...sub, ...updates };
        if (updates.text && !updates.words) {
          const words = updates.text
            .split(' ')
            .filter(Boolean)
            .map((word, idx, arr) => {
              const step = (updated.end - updated.start) / arr.length;
              return {
                word,
                start: updated.start + idx * step,
                end: updated.start + (idx + 1) * step,
              };
            });
          updated.words = words;
        }
        return updated;
      }),
    }));
  },

  deleteSubtitle: (id) => {
    set((state) => ({
      subtitles: state.subtitles.filter((s) => s.id !== id),
      selectedSubtitleId: state.selectedSubtitleId === id ? null : state.selectedSubtitleId,
    }));
  },

  setSelectedSubtitleId: (id) => set({ selectedSubtitleId: id }),

  setStyle: (styleUpdates) => {
    set((state) => ({
      style: { ...state.style, ...styleUpdates },
    }));
  },

  applyPreset: (preset) => {
    const presetValues = CAPTION_PRESETS[preset];
    if (presetValues) {
      set((state) => ({
        style: { ...state.style, ...presetValues },
      }));
    }
  },

  resetCaptions: () => {
    set({
      subtitles: [],
      selectedSubtitleId: null,
      style: defaultStyle,
      enabled: true,
    });
  },
}));
