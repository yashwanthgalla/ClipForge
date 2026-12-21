import type { VideoMetadata, CropRect, CropKeyframe, VideoEffects, TextOverlay } from '../../types/video';
import type { ClipSegment, AudioSettings } from '../../types/timeline';
import type { AudioClipItem, AudioMixMode, AudioTrackAsset } from '../../types/audio';
import type { SubtitleItem, CaptionStyle } from '../../types/captions';
import type { ExportSettings } from '../../types/export';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';
import { interpolateCropAtTime } from '../../utils/cropUtils';
import { createManagedObjectURL } from '../../utils/memoryUtils';
import { getMusicStartOffset, renderSequenceToBuffer, sanitizeFileName } from '../../utils/audioEngine';
import { drawFrame } from './drawFrame';

export interface RenderOptions {
  video: VideoMetadata;
  segment: ClipSegment;
  baseCrop: CropRect;
  keyframes: CropKeyframe[];
  effects: VideoEffects;
  subtitles: SubtitleItem[];
  captionStyle: CaptionStyle;
  burnSubtitles: boolean;
  textOverlays: TextOverlay[];
  audioSettings: AudioSettings;
  exportSettings: ExportSettings;
  customAudio?: {
    clips: AudioClipItem[];
    assets: Record<string, AudioTrackAsset>;
    masterVolume: number;
    loop: boolean;
    mixMode: AudioMixMode;
  };
  customFileName?: string;
  onProgress: (progress: number, statusText: string) => void;
  shouldCancel: () => boolean;
}

export function outputSize(settings: ExportSettings) {
  const aspect = ASPECT_RATIOS[settings.aspectRatio];
  const scale = { '720p': 2/3, '1080p': 1, '4k': 2 }[settings.resolution];
  return { width: aspect.width * scale, height: aspect.height * scale };
}

export function recorderFormat() {
  if (typeof MediaRecorder === 'undefined') return '';
  return ['video/mp4;codecs=avc1.4D4033,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/mp4', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type)) ?? '';
}

function waitFor(el: HTMLVideoElement, event: string, cancelled: () => boolean) {
  return new Promise<void>((resolve, reject) => {
    const deadline = Date.now() + 30000;
    const poll = setInterval(() => {
      if (cancelled() || Date.now() > deadline) failed();
    }, 120);
    function cleanup() {
      clearInterval(poll);
      el.removeEventListener(event, done);
      el.removeEventListener('error', failed);
    }
    function done() { cleanup(); resolve(); }
    function failed() { cleanup(); reject(new Error('Could not decode the source video.')); }
    el.addEventListener(event, done);
    el.addEventListener('error', failed);
  });
}

export async function renderClipToBlob(options: RenderOptions) {
  const { video, segment, exportSettings, audioSettings, shouldCancel, onProgress } = options;
  const mimeType = recorderFormat();
  if (!mimeType) throw new Error('Video recording is unavailable. Try a current version of Chrome or Edge.');
  const canvas = document.createElement('canvas');
  Object.assign(canvas, outputSize(exportSettings));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas unavailable. Try a smaller resolution.');
  const bitrate = { high: 10000000, medium: 5000000, low: 2500000 }[exportSettings.quality];
  const paint = (source: Parameters<typeof drawFrame>[1], time: number) => {
    const { baseCrop, keyframes, effects, subtitles, captionStyle, burnSubtitles, textOverlays } = options;
    const crop = keyframes.length ? interpolateCropAtTime(keyframes, time, baseCrop) : baseCrop;
    drawFrame(ctx, source, crop, effects, time, textOverlays, burnSubtitles ? subtitles : [], captionStyle);
  };
  const finish = (blob: Blob) => {
    const ext = blob.type.startsWith('video/mp4') ? 'mp4' : 'webm';
    const fileName = options.customFileName
      ? sanitizeFileName(options.customFileName) + '.' + ext
      : 'clipforge-' + segment.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + exportSettings.aspectRatio.replace(':', 'x') + '.' + ext;
    return { url: createManagedObjectURL(blob), fileName };
  };

  const hasCustomMusic = Boolean(options.customAudio && options.customAudio.clips.length > 0);
  const canFastEncode =
    Boolean(video.file) &&
    typeof VideoEncoder !== 'undefined' &&
    audioSettings.videoVolume === 100 &&
    !hasCustomMusic;

  if (canFastEncode && video.file) {
    const { encodeSegment } = await import('./encodeSegment');
    const blob = await encodeSegment(video.file, options, mimeType, bitrate, canvas, paint);
    if (blob) return finish(blob);
  }
  if (shouldCancel()) throw new Error('Export cancelled.');

  const source = document.createElement('video');
  source.playsInline = true;
  source.preload = 'auto';
  const stream = canvas.captureStream(exportSettings.fps);
  let audio: AudioContext | undefined;
  let musicSource: AudioBufferSourceNode | undefined;
  let recorder: MediaRecorder | undefined;
  const visibility = new AbortController();
  try {
    // Real-time mixer path (also used whenever edited songs or custom audio volume are active).
    const needAudioMix = typeof AudioContext !== 'undefined' && (!audioSettings.isMuted || hasCustomMusic);
    let musicBuffer: AudioBuffer | null = null;
    if (needAudioMix) {
      audio = new AudioContext();
      const destination = audio.createMediaStreamDestination();

      if (!audioSettings.isMuted) {
        const gain = audio.createGain();
        gain.gain.value = audioSettings.videoVolume / 100;
        audio.createMediaElementSource(source).connect(gain).connect(destination);
      } else {
        source.muted = true;
      }

      if (hasCustomMusic && options.customAudio) {
        const clipLen = Math.max(0.2, segment.end - segment.start);
        musicBuffer = await renderSequenceToBuffer(
          options.customAudio.clips,
          options.customAudio.assets,
          {
            targetDuration: clipLen,
            startOffset: getMusicStartOffset(segment.start, options.customAudio.mixMode),
            loop: options.customAudio.loop,
            masterVolume: options.customAudio.masterVolume,
            sampleRate: audio.sampleRate,
          }
        );
        if (musicBuffer) {
          musicSource = audio.createBufferSource();
          musicSource.buffer = musicBuffer;
          musicSource.connect(destination);
        }
      }

      destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
      await audio.resume();
    } else source.muted = true;

    const loaded = waitFor(source, 'loadeddata', shouldCancel);
    source.src = video.url;
    await loaded;
    if (segment.start > 0) {
      const seek = waitFor(source, 'seeked', shouldCancel);
      source.currentTime = segment.start;
      await seek;
    }
    const draw = () => paint(source, source.currentTime);
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
    const chunks: Blob[] = [];
    let recordingError = false;
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onerror = () => { recordingError = true; };
    const stopped = new Promise<void>(resolve => { recorder!.onstop = () => resolve(); });
    draw();
    recorder.start();
    if (musicSource && audio) {
      musicSource.start(audio.currentTime);
    }
    await source.play();
    let previousTime = -1;
    let lastChange = performance.now();
    function holdWhenHidden() {
      if (document.hidden && recorder?.state === 'recording') {
        source.pause();
        recorder.pause();
      }
    }
    document.addEventListener('visibilitychange', holdWhenHidden, { signal: visibility.signal });
    holdWhenHidden();
    while (source.currentTime < segment.end && !source.ended) {
      if (shouldCancel()) throw new Error('Export cancelled.');
      if (recorder.state === 'paused') {
        if (document.hidden) {
          await new Promise(resolve => setTimeout(resolve, 250));
          continue;
        }
        recorder.resume();
        await source.play();
        lastChange = performance.now();
      }
      if (recordingError || source.error || performance.now() - lastChange > 15000) {
        throw new Error('Recording stalled. Try a lower resolution or another browser.');
      }
      if (previousTime !== source.currentTime) {
        previousTime = source.currentTime;
        lastChange = performance.now();
        draw();
        const fraction = (previousTime - segment.start) / (segment.end - segment.start);
        onProgress(Math.max(0, Math.min(99, fraction * 100)), segment.name);
      }
      await new Promise(resolve => setTimeout(resolve, 1000 / exportSettings.fps));
    }
    source.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
    if (recordingError || !chunks.length) throw new Error('No frames recorded. Try a lower resolution.');
    return finish(new Blob(chunks, { type: recorder.mimeType || mimeType }));
  } finally {
    source.pause();
    visibility.abort();
    if (musicSource) {
      try { musicSource.stop(); } catch { /* ignore */ }
    }
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach(track => track.stop());
    if (audio) void audio.close().catch(() => {});
    source.removeAttribute('src');
    source.load();
    canvas.width = canvas.height = 0;
  }
}
