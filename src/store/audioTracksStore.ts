import { create } from 'zustand';
import type { AudioClipItem, AudioMixMode, AudioTrackAsset } from '../types/audio';
import { computePeaks, renderSequenceToBuffer } from '../utils/audioEngine';

interface AudioTracksState {
  assets: Record<string, AudioTrackAsset>;
  clips: AudioClipItem[];
  selectedClipId: string | null;
  playhead: number; // seconds inside selected clip
  masterVolume: number; // 0..100
  mixMode: AudioMixMode;
  loop: boolean;
  isBusy: boolean;
  error: string | null;

  addAsset: (asset: AudioTrackAsset) => void;
  appendClipFromAsset: (assetId: string) => void;
  removeAsset: (assetId: string) => void;
  selectClip: (id: string | null) => void;
  setPlayhead: (t: number) => void;
  setMasterVolume: (vol: number) => void;
  setMixMode: (mode: AudioMixMode) => void;
  setLoop: (loop: boolean) => void;
  setError: (msg: string | null) => void;

  updateClip: (id: string, patch: Partial<Omit<AudioClipItem, 'id' | 'assetId'>>) => void;
  splitClipAt: (id: string, offsetSeconds: number) => void;
  duplicateClip: (id: string) => void;
  removeClip: (id: string) => void;
  moveClip: (id: string, direction: -1 | 1) => void;
  mergeWithNext: (id: string) => Promise<void>;
  mergeAll: () => Promise<void>;
  clearAll: () => void;
}

function makeClipId() {
  return `aclip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const useAudioTracksStore = create<AudioTracksState>((set, get) => ({
  assets: {},
  clips: [],
  selectedClipId: null,
  playhead: 0,
  masterVolume: 70,
  mixMode: 'per_clip',
  loop: true,
  isBusy: false,
  error: null,

  addAsset: (asset) => {
    const newClip: AudioClipItem = {
      id: makeClipId(),
      assetId: asset.id,
      name: asset.name,
      sourceStart: 0,
      sourceEnd: Number(asset.duration.toFixed(2)),
      volume: 100,
      fadeIn: 0.4,
      fadeOut: 0.6,
      color: asset.color,
    };
    set((s) => ({
      assets: { ...s.assets, [asset.id]: asset },
      clips: [...s.clips, newClip],
      selectedClipId: newClip.id,
      playhead: 0,
      error: null,
    }));
  },

  appendClipFromAsset: (assetId) => {
    const asset = get().assets[assetId];
    if (!asset) return;
    const newClip: AudioClipItem = {
      id: makeClipId(),
      assetId: asset.id,
      name: asset.name,
      sourceStart: 0,
      sourceEnd: Number(asset.duration.toFixed(2)),
      volume: 100,
      fadeIn: 0,
      fadeOut: 0,
      color: asset.color,
    };
    set((s) => ({
      clips: [...s.clips, newClip],
      selectedClipId: newClip.id,
      playhead: 0,
    }));
  },

  removeAsset: (assetId) => {
    set((s) => {
      const nextAssets = { ...s.assets };
      delete nextAssets[assetId];
      const nextClips = s.clips.filter((c) => c.assetId !== assetId);
      const nextSelected = nextClips.some((c) => c.id === s.selectedClipId)
        ? s.selectedClipId
        : nextClips[0]?.id ?? null;
      return { assets: nextAssets, clips: nextClips, selectedClipId: nextSelected };
    });
  },

  selectClip: (id) => set({ selectedClipId: id, playhead: 0 }),
  setPlayhead: (playhead) => set({ playhead: Math.max(0, playhead) }),
  setMasterVolume: (masterVolume) => set({ masterVolume: Math.max(0, Math.min(100, masterVolume)) }),
  setMixMode: (mixMode) => set({ mixMode }),
  setLoop: (loop) => set({ loop }),
  setError: (error) => set({ error }),

  updateClip: (id, patch) => {
    set((s) => ({
      clips: s.clips.map((c) => {
        if (c.id !== id) return c;
        const asset = s.assets[c.assetId];
        const maxDur = asset?.duration ?? c.sourceEnd;
        const nextStart = patch.sourceStart !== undefined
          ? Math.max(0, Math.min(maxDur - 0.2, patch.sourceStart))
          : c.sourceStart;
        const nextEnd = patch.sourceEnd !== undefined
          ? Math.min(maxDur, Math.max(nextStart + 0.2, patch.sourceEnd))
          : Math.max(nextStart + 0.2, c.sourceEnd);
        return {
          ...c,
          ...patch,
          sourceStart: Number(nextStart.toFixed(2)),
          sourceEnd: Number(nextEnd.toFixed(2)),
        };
      }),
    }));
  },

  splitClipAt: (id, offsetSeconds) => {
    const { clips } = get();
    const idx = clips.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const clip = clips[idx];
    const dur = clip.sourceEnd - clip.sourceStart;
    const splitPoint = Math.max(0.2, Math.min(dur - 0.2, offsetSeconds));
    if (dur < 0.5) return;

    const cutAt = Number((clip.sourceStart + splitPoint).toFixed(2));
    const baseName = clip.name.replace(/ \(Part \d+\)$/, '');
    const left: AudioClipItem = {
      ...clip,
      name: `${baseName} (Part 1)`,
      sourceEnd: cutAt,
      fadeOut: 0,
    };
    const right: AudioClipItem = {
      ...clip,
      id: makeClipId(),
      name: `${baseName} (Part 2)`,
      sourceStart: cutAt,
      fadeIn: 0,
    };

    const nextClips = [...clips.slice(0, idx), left, right, ...clips.slice(idx + 1)];
    set({ clips: nextClips, selectedClipId: right.id, playhead: 0 });
  },

  duplicateClip: (id) => {
    const { clips } = get();
    const idx = clips.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const orig = clips[idx];
    const copy: AudioClipItem = {
      ...orig,
      id: makeClipId(),
      name: orig.name.includes('Copy') ? orig.name : `${orig.name} (Copy)`,
    };
    set({
      clips: [...clips.slice(0, idx + 1), copy, ...clips.slice(idx + 1)],
      selectedClipId: copy.id,
      playhead: 0,
    });
  },

  removeClip: (id) => {
    set((s) => {
      const next = s.clips.filter((c) => c.id !== id);
      const nextSelected =
        s.selectedClipId === id ? next[0]?.id ?? null : s.selectedClipId;
      return { clips: next, selectedClipId: nextSelected, playhead: 0 };
    });
  },

  moveClip: (id, direction) => {
    set((s) => {
      const idx = s.clips.findIndex((c) => c.id === id);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= s.clips.length) return s;
      const next = [...s.clips];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { clips: next };
    });
  },

  mergeWithNext: async (id) => {
    const { clips, assets } = get();
    const idx = clips.findIndex((c) => c.id === id);
    if (idx < 0 || idx >= clips.length - 1) return;

    set({ isBusy: true, error: null });
    try {
      const pair = [clips[idx], clips[idx + 1]];
      const mergedBuffer = await renderSequenceToBuffer(pair, assets, {
        masterVolume: 100,
        loop: false,
      });
      if (!mergedBuffer) throw new Error('Could not merge audio clips.');

      const mergedName = `${pair[0].name.replace(/ \(Part \d+\)$/, '')} + ${pair[1].name.replace(/ \(Part \d+\)$/, '')}`.slice(0, 48);
      const mergedAsset: AudioTrackAsset = {
        id: `asset_merged_${Date.now()}`,
        name: mergedName,
        duration: mergedBuffer.duration,
        buffer: mergedBuffer,
        peaks: computePeaks(mergedBuffer, 180),
        color: '#a78bfa',
        sampleRate: mergedBuffer.sampleRate,
        channels: mergedBuffer.numberOfChannels,
      };
      const mergedClip: AudioClipItem = {
        id: makeClipId(),
        assetId: mergedAsset.id,
        name: mergedName,
        sourceStart: 0,
        sourceEnd: Number(mergedBuffer.duration.toFixed(2)),
        volume: 100,
        fadeIn: 0,
        fadeOut: 0,
        color: mergedAsset.color,
      };

      set((s) => ({
        assets: { ...s.assets, [mergedAsset.id]: mergedAsset },
        clips: [...s.clips.slice(0, idx), mergedClip, ...s.clips.slice(idx + 2)],
        selectedClipId: mergedClip.id,
        playhead: 0,
        isBusy: false,
      }));
    } catch (err) {
      set({
        isBusy: false,
        error: err instanceof Error ? err.message : 'Failed to merge clips.',
      });
    }
  },

  mergeAll: async () => {
    const { clips, assets } = get();
    if (clips.length < 2) return;

    set({ isBusy: true, error: null });
    try {
      const mergedBuffer = await renderSequenceToBuffer(clips, assets, {
        masterVolume: 100,
        loop: false,
      });
      if (!mergedBuffer) throw new Error('Could not merge audio track.');

      const mergedName = `Merged Mix (${clips.length} tracks)`;
      const mergedAsset: AudioTrackAsset = {
        id: `asset_mix_${Date.now()}`,
        name: mergedName,
        duration: mergedBuffer.duration,
        buffer: mergedBuffer,
        peaks: computePeaks(mergedBuffer, 180),
        color: '#8b5cf6',
        sampleRate: mergedBuffer.sampleRate,
        channels: mergedBuffer.numberOfChannels,
      };
      const mergedClip: AudioClipItem = {
        id: makeClipId(),
        assetId: mergedAsset.id,
        name: mergedName,
        sourceStart: 0,
        sourceEnd: Number(mergedBuffer.duration.toFixed(2)),
        volume: 100,
        fadeIn: 0,
        fadeOut: 0,
        color: mergedAsset.color,
      };

      set((s) => ({
        assets: { ...s.assets, [mergedAsset.id]: mergedAsset },
        clips: [mergedClip],
        selectedClipId: mergedClip.id,
        playhead: 0,
        isBusy: false,
      }));
    } catch (err) {
      set({
        isBusy: false,
        error: err instanceof Error ? err.message : 'Failed to merge audio track.',
      });
    }
  },

  clearAll: () => set({ assets: {}, clips: [], selectedClipId: null, playhead: 0, error: null }),
}));
