import type { AudioClipItem, AudioMixMode, AudioTrackAsset } from '../types/audio';

const TRACK_COLORS = ['#8b5cf6', '#ec4899', '#38bdf8', '#34d399', '#f59e0b', '#a78bfa'];
let colorCursor = 0;

function nextColor(): string {
  const c = TRACK_COLORS[colorCursor % TRACK_COLORS.length];
  colorCursor += 1;
  return c;
}

function getAudioContextClass(): typeof AudioContext {
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctx = w.AudioContext || w.webkitAudioContext;
  if (!Ctx) throw new Error('Web Audio API is unavailable in this browser.');
  return Ctx;
}

export function computePeaks(buffer: AudioBuffer, bucketCount = 160): number[] {
  const channelCount = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  const blockSize = Math.max(1, Math.floor(totalSamples / bucketCount));
  const peaks: number[] = new Array(bucketCount).fill(0);

  let maxVal = 0;
  for (let i = 0; i < bucketCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 64));
    for (let ch = 0; ch < channelCount; ch++) {
      const data = buffer.getChannelData(ch);
      for (let s = start; s < end; s += stride) {
        const v = Math.abs(data[s]);
        if (v > peak) peak = v;
      }
    }
    peaks[i] = peak;
    if (peak > maxVal) maxVal = peak;
  }

  if (maxVal > 0) {
    for (let i = 0; i < peaks.length; i++) {
      peaks[i] = Math.min(1, peaks[i] / maxVal);
    }
  }
  return peaks;
}

export function slicePeaks(
  peaks: number[],
  assetDuration: number,
  startSec: number,
  endSec: number,
  targetBars = 64
): number[] {
  if (!peaks.length || assetDuration <= 0 || endSec <= startSec) {
    return new Array(targetBars).fill(0.08);
  }
  const sIdx = Math.max(0, (startSec / assetDuration) * peaks.length);
  const eIdx = Math.min(peaks.length, (endSec / assetDuration) * peaks.length);
  const span = Math.max(0.001, eIdx - sIdx);
  const out: number[] = [];
  for (let i = 0; i < targetBars; i++) {
    const a = Math.floor(sIdx + (i / targetBars) * span);
    const b = Math.min(peaks.length, Math.max(a + 1, Math.ceil(sIdx + ((i + 1) / targetBars) * span)));
    let max = 0;
    for (let j = a; j < b; j++) {
      if (peaks[j] > max) max = peaks[j];
    }
    out.push(Math.max(0.05, max));
  }
  return out;
}

export async function decodeAudioFile(file: File): Promise<AudioTrackAsset> {
  const Ctx = getAudioContextClass();
  const ctx = new Ctx();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const baseName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Audio Track';
    return {
      id: `asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: baseName,
      file,
      duration: audioBuffer.duration,
      buffer: audioBuffer,
      peaks: computePeaks(audioBuffer, 180),
      color: nextColor(),
      sampleRate: audioBuffer.sampleRate,
      channels: audioBuffer.numberOfChannels,
    };
  } finally {
    void ctx.close().catch(() => {});
  }
}

export function totalSequenceDuration(clips: AudioClipItem[]): number {
  return clips.reduce((sum, c) => sum + Math.max(0, c.sourceEnd - c.sourceStart), 0);
}

/**
 * Renders the ordered, trimmed, faded audio clip sequence into a single AudioBuffer.
 * Works for merging clips into one track, downloading WAV, and exporting video.
 */
export async function renderSequenceToBuffer(
  clips: AudioClipItem[],
  assets: Record<string, AudioTrackAsset>,
  options?: {
    targetDuration?: number;
    startOffset?: number;
    loop?: boolean;
    masterVolume?: number; // 0..100
    sampleRate?: number;
  }
): Promise<AudioBuffer | null> {
  const validClips = clips.filter(
    c => assets[c.assetId] && c.sourceEnd - c.sourceStart > 0.05
  );
  if (!validClips.length) return null;

  const seqDuration = totalSequenceDuration(validClips);
  if (seqDuration <= 0.05) return null;

  const sampleRate = options?.sampleRate || assets[validClips[0].assetId].sampleRate || 44100;
  const masterGain = Math.max(0, (options?.masterVolume ?? 100) / 100);
  const startOffset = Math.max(0, options?.startOffset ?? 0);
  const targetDuration = options?.targetDuration ?? seqDuration;
  const loop = Boolean(options?.loop);

  if (targetDuration <= 0.05) return null;

  // Build flat timeline events from the sequence (repeating if looping to fill targetDuration)
  const totalFrames = Math.max(1, Math.ceil(targetDuration * sampleRate));
  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  const schedulePass = (passStartTime: number) => {
    let cursor = passStartTime;
    for (const clip of validClips) {
      const asset = assets[clip.assetId];
      if (!asset) continue;
      const clipDur = Math.max(0.05, clip.sourceEnd - clip.sourceStart);
      const clipStart = cursor;
      const clipEnd = clipStart + clipDur;
      cursor = clipEnd;

      // Skip clips that end completely before the requested output window
      if (clipEnd <= 0 || clipStart >= targetDuration) continue;

      const src = offline.createBufferSource();
      src.buffer = asset.buffer;

      const gainNode = offline.createGain();
      const peakGain = Math.max(0, (clip.volume / 100) * masterGain);

      // Compute visible slice against output window [0, targetDuration]
      const offsetIntoClip = Math.max(0, -clipStart);
      const startWhen = Math.max(0, clipStart);
      const srcOffset = Math.min(asset.buffer.duration - 0.01, Math.max(0, clip.sourceStart + offsetIntoClip));
      const playDuration = Math.min(clipDur - offsetIntoClip, targetDuration - startWhen);
      if (playDuration <= 0.01) continue;

      const fadeIn = Math.min(clip.fadeIn || 0, clipDur * 0.45);
      const fadeOut = Math.min(clip.fadeOut || 0, clipDur * 0.45);

      gainNode.gain.setValueAtTime(peakGain, clipStart);
      if (fadeIn > 0.01) {
        gainNode.gain.setValueAtTime(0.0001, clipStart);
        gainNode.gain.linearRampToValueAtTime(peakGain, clipStart + fadeIn);
      }
      if (fadeOut > 0.01) {
        const fadeOutStart = Math.max(clipStart + fadeIn, clipEnd - fadeOut);
        gainNode.gain.setValueAtTime(peakGain, fadeOutStart);
        gainNode.gain.linearRampToValueAtTime(0.0001, clipEnd);
      }

      src.connect(gainNode);
      gainNode.connect(offline.destination);
      src.start(startWhen, srcOffset, playDuration);
    }
  };

  if (loop) {
    const initialShift = -(startOffset % seqDuration);
    for (let passStart = initialShift; passStart < targetDuration; passStart += seqDuration) {
      schedulePass(passStart);
    }
  } else {
    schedulePass(-startOffset);
  }

  return offline.startRendering();
}

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataLength = buffer.length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export function getMusicStartOffset(
  segmentStart: number,
  mixMode: AudioMixMode
): number {
  return mixMode === 'continuous' ? segmentStart : 0;
}

export function sanitizeFileName(raw: string, fallback = 'clipforge-export'): string {
  const cleaned = raw
    .trim()
    .replace(/\.(mp4|webm|mov|wav|mp3)$/i, '')
    .replace(/[^a-zA-Z0-9._ -]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}
