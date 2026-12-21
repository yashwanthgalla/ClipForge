import { create } from 'zustand';
import { AudioSettings, ClipSegment, ThumbnailFrame, WaveformData } from '../types/timeline';

interface TimelineState {
  segments: ClipSegment[];
  activeSegmentId: string;
  zoom: number; // 1 to 5
  thumbnails: ThumbnailFrame[];
  waveform: WaveformData | null;
  audioSettings: AudioSettings;

  // Actions
  setSegments: (segments: ClipSegment[]) => void;
  setActiveSegmentId: (id: string) => void;
  addSegment: (start: number, end: number, name?: string) => void;
  updateSegment: (id: string, updates: Partial<ClipSegment>) => void;
  deleteSegment: (id: string) => void;
  duplicateSegment: (id: string) => void;
  splitSegmentAtTime: (id: string, time: number) => void;
  trimActiveStart: (newStart: number) => void;
  trimActiveEnd: (newEnd: number) => void;
  setZoom: (zoom: number) => void;
  setThumbnails: (thumbnails: ThumbnailFrame[]) => void;
  setWaveform: (waveform: WaveformData | null) => void;
  setAudioSettings: (settings: Partial<AudioSettings>) => void;
  resetTimeline: (duration?: number) => void;
}

const defaultAudioSettings: AudioSettings = {
  videoVolume: 100,
  isMuted: false,
  fadeInDuration: 0,
  fadeOutDuration: 0,
  bgMusicVolume: 50,
  bgMusicStartOffset: 0,
  bgMusicLoop: true,
};

const segmentColors = ['#8b5cf6', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#06b6d4'];

export const useTimelineStore = create<TimelineState>((set, get) => ({
  segments: [
    {
      id: 'seg_default',
      name: 'Clip 1',
      start: 0,
      end: 10,
      color: segmentColors[0],
    },
  ],
  activeSegmentId: 'seg_default',
  zoom: 1,
  thumbnails: [],
  waveform: null,
  audioSettings: defaultAudioSettings,

  setSegments: (segments) => set({ segments }),
  setActiveSegmentId: (activeSegmentId) => set({ activeSegmentId }),

  addSegment: (start, end, name) => {
    const { segments } = get();
    const newId = 'seg_' + Math.random().toString(36).substring(2, 9);
    const color = segmentColors[segments.length % segmentColors.length];
    const newSegment: ClipSegment = {
      id: newId,
      name: name || `Clip ${segments.length + 1}`,
      start: Math.max(0, start),
      end: Math.max(start + 0.5, end),
      color,
    };
    set({
      segments: [...segments, newSegment],
      activeSegmentId: newId,
    });
  },

  updateSegment: (id, updates) => {
    set((state) => ({
      segments: state.segments.map((seg) => (seg.id === id ? { ...seg, ...updates } : seg)),
    }));
  },

  deleteSegment: (id) => {
    const { segments, activeSegmentId } = get();
    if (segments.length <= 1) return; // Keep at least one segment
    const remaining = segments.filter((s) => s.id !== id);
    set({
      segments: remaining,
      activeSegmentId: activeSegmentId === id ? remaining[0].id : activeSegmentId,
    });
  },

  duplicateSegment: (id) => {
    const { segments } = get();
    const target = segments.find((s) => s.id === id);
    if (!target) return;
    const newId = 'seg_' + Math.random().toString(36).substring(2, 9);
    const color = segmentColors[(segments.length + 1) % segmentColors.length];
    const dup: ClipSegment = {
      ...target,
      id: newId,
      name: `${target.name} (Copy)`,
      color,
    };
    set({
      segments: [...segments, dup],
      activeSegmentId: newId,
    });
  },

  splitSegmentAtTime: (id, time) => {
    const { segments } = get();
    const targetIndex = segments.findIndex((s) => s.id === id);
    if (targetIndex === -1) return;
    const target = segments[targetIndex];
    if (time <= target.start + 0.3 || time >= target.end - 0.3) return;

    const segA: ClipSegment = {
      ...target,
      end: time,
    };
    const segB: ClipSegment = {
      id: 'seg_' + Math.random().toString(36).substring(2, 9),
      name: `${target.name} (Part 2)`,
      start: time,
      end: target.end,
      color: segmentColors[(segments.length + 1) % segmentColors.length],
    };

    const newSegments = [...segments];
    newSegments.splice(targetIndex, 1, segA, segB);
    set({ segments: newSegments, activeSegmentId: segB.id });
  },

  trimActiveStart: (newStart) => {
    const { activeSegmentId, segments } = get();
    const target = segments.find((s) => s.id === activeSegmentId);
    if (!target) return;
    const validStart = Math.min(newStart, target.end - 0.2);
    get().updateSegment(activeSegmentId, { start: Math.max(0, validStart) });
  },

  trimActiveEnd: (newEnd) => {
    const { activeSegmentId, segments } = get();
    const target = segments.find((s) => s.id === activeSegmentId);
    if (!target) return;
    const validEnd = Math.max(newEnd, target.start + 0.2);
    get().updateSegment(activeSegmentId, { end: validEnd });
  },

  setZoom: (zoom) => set({ zoom: Math.min(5, Math.max(0.5, zoom)) }),
  setThumbnails: (thumbnails) => set({ thumbnails }),
  setWaveform: (waveform) => set({ waveform }),

  setAudioSettings: (settings) => {
    set((state) => ({
      audioSettings: { ...state.audioSettings, ...settings },
    }));
  },

  resetTimeline: (duration = 10) => {
    set({
      segments: [
        {
          id: 'seg_default',
          name: 'Clip 1',
          start: 0,
          end: duration,
          color: segmentColors[0],
        },
      ],
      activeSegmentId: 'seg_default',
      zoom: 1,
      thumbnails: [],
      waveform: null,
      audioSettings: defaultAudioSettings,
    });
  },
}));
