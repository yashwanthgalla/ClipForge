import { VideoMetadata, CropRect, CropKeyframe, VideoEffects, TextOverlay } from '../../types/video';
import { ClipSegment, AudioSettings } from '../../types/timeline';
import { SubtitleItem, CaptionStyle } from '../../types/captions';
import { ExportSettings } from '../../types/export';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';
import { interpolateCropAtTime } from '../../utils/cropUtils';
import { createManagedObjectURL } from '../../utils/memoryUtils';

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
  onProgress: (progress: number, statusText: string) => void;
  shouldCancel: () => boolean;
}

export async function renderClipToBlob(options: RenderOptions): Promise<{ blob: Blob; url: string; fileName: string }> {
  const {
    video,
    segment,
    baseCrop,
    keyframes,
    effects,
    subtitles,
    captionStyle,
    burnSubtitles,
    textOverlays,
    audioSettings,
    exportSettings,
    onProgress,
    shouldCancel,
  } = options;

  onProgress(5, `Preparing ${segment.name}...`);

  // 1. Determine output canvas dimensions based on resolution and aspect ratio
  const aspectConfig = ASPECT_RATIOS[exportSettings.aspectRatio] || ASPECT_RATIOS['9:16'];
  let targetWidth = 1080;
  let targetHeight = 1920;

  if (exportSettings.aspectRatio === '9:16') {
    if (exportSettings.resolution === '720p') {
      targetWidth = 720;
      targetHeight = 1280;
    } else if (exportSettings.resolution === '4k') {
      targetWidth = 2160;
      targetHeight = 3840;
    } else {
      targetWidth = 1080;
      targetHeight = 1920;
    }
  } else if (exportSettings.aspectRatio === '1:1') {
    targetWidth = exportSettings.resolution === '720p' ? 720 : 1080;
    targetHeight = targetWidth;
  } else if (exportSettings.aspectRatio === '16:9') {
    targetWidth = exportSettings.resolution === '720p' ? 1280 : 1920;
    targetHeight = exportSettings.resolution === '720p' ? 720 : 1080;
  } else if (exportSettings.aspectRatio === '4:5') {
    targetWidth = 1080;
    targetHeight = 1350;
  }

  const fps = exportSettings.fps || 30;
  const startSec = Math.max(0, segment.start);
  const endSec = Math.min(video.duration, segment.end);
  const clipDuration = Math.max(0.5, endSec - startSec);
  const totalFrames = Math.ceil(clipDuration * fps);

  // 2. Offscreen Canvas for rendering
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not create offscreen canvas context.');

  // 3. Setup dedicated video element for frame stepping
  const videoEl = document.createElement('video');
  videoEl.src = video.url;
  videoEl.crossOrigin = 'anonymous';
  videoEl.playsInline = true;
  videoEl.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    let resolved = false;
    const ok = () => {
      if (!resolved) {
        resolved = true;
        resolve();
      }
    };
    videoEl.onloadeddata = ok;
    videoEl.oncanplay = ok;
    videoEl.onerror = () => {
      if (!resolved) reject(new Error('Failed to load video stream for rendering.'));
    };
    setTimeout(ok, 2000); // 2s timeout fallback
  });

  // 4. Web Audio mixing (Carefully managed lifecycle to prevent context limit errors)
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let audioCtx: AudioContext | null = null;
  let audioDestination: MediaStreamAudioDestinationNode | null = null;

  try {
    audioCtx = new AudioCtx();
    audioDestination = audioCtx.createMediaStreamDestination();

    const videoSourceNode = audioCtx.createMediaElementSource(videoEl);
    const videoGainNode = audioCtx.createGain();
    const vol = audioSettings.isMuted ? 0 : audioSettings.videoVolume / 100;
    videoGainNode.gain.setValueAtTime(vol, audioCtx.currentTime);
    videoSourceNode.connect(videoGainNode);
    videoGainNode.connect(audioDestination);
  } catch {
    // MediaElementSource can only be called once or may fail in certain environments
  }

  const canvasStream = canvas.captureStream(fps);
  const audioTracks = audioDestination ? audioDestination.stream.getAudioTracks() : [];
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioTracks,
  ]);

  const mimeType = MediaRecorder.isTypeSupported('video/mp4')
    ? 'video/mp4'
    : MediaRecorder.isTypeSupported('video/webm;codecs=h264')
    ? 'video/webm;codecs=h264'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const bitrate =
    exportSettings.quality === 'high'
      ? 10_000_000
      : exportSettings.quality === 'medium'
      ? 5_000_000
      : 2_500_000;

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: bitrate,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const recordingPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      resolve(blob);
    };
  });

  recorder.start();

  // 5. Seek video to segment start position
  videoEl.currentTime = startSec;
  await new Promise<void>((r) => {
    let done = false;
    videoEl.onseeked = () => {
      if (!done) {
        done = true;
        r();
      }
    };
    setTimeout(() => {
      if (!done) {
        done = true;
        r();
      }
    }, 400);
  });

  // 6. Frame-by-frame rendering loop with high efficiency
  onProgress(10, 'Encoding frames...');

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (shouldCancel()) {
        recorder.stop();
        throw new Error('Export cancelled by user.');
      }

      const currentClipTime = frame / fps;
      const globalVideoTime = startSec + currentClipTime;

      // Seek video to exact frame
      await new Promise<void>((res) => {
        let done = false;
        videoEl.currentTime = globalVideoTime;
        videoEl.onseeked = () => {
          if (!done) {
            done = true;
            res();
          }
        };
        setTimeout(() => {
          if (!done) {
            done = true;
            res();
          }
        }, 50);
      });

      // Crop coordinates
      const cropAtFrame = keyframes.length > 0
        ? interpolateCropAtTime(keyframes, globalVideoTime, baseCrop)
        : baseCrop;

      // Draw background
      const vW = videoEl.videoWidth || 1280;
      const vH = videoEl.videoHeight || 720;

      if (effects.backgroundMode === 'blur') {
        ctx.save();
        ctx.filter = 'blur(30px) brightness(0.65)';
        const scaleBg = Math.max(targetWidth / vW, targetHeight / vH);
        const bgW = vW * scaleBg;
        const bgH = vH * scaleBg;
        const bgX = (targetWidth - bgW) / 2;
        const bgY = (targetHeight - bgH) / 2;
        try {
          ctx.drawImage(videoEl, bgX, bgY, bgW, bgH);
        } catch {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
        }
        ctx.restore();
      } else if (effects.backgroundMode === 'color') {
        ctx.fillStyle = effects.backgroundColor || '#000000';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      } else {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }

      // Draw cropped video with effects filter
      ctx.save();
      let filterStr = `brightness(${100 + effects.brightness}%) contrast(${100 + effects.contrast}%) saturate(${100 + effects.saturation}%)`;
      if (effects.blur > 0) filterStr += ` blur(${effects.blur}px)`;
      if (effects.filterPreset === 'vibrant') filterStr += ' saturate(140%) contrast(110%)';
      else if (effects.filterPreset === 'cinema') filterStr += ' contrast(115%) sepia(20%)';
      else if (effects.filterPreset === 'moody') filterStr += ' contrast(125%) saturate(80%)';
      else if (effects.filterPreset === 'warm') filterStr += ' sepia(30%) saturate(120%)';
      else if (effects.filterPreset === 'cool') filterStr += ' hue-rotate(180deg) saturate(90%)';
      else if (effects.filterPreset === 'bw') filterStr += ' grayscale(100%) contrast(120%)';

      ctx.filter = filterStr;

      const sx = Math.max(0, cropAtFrame.x);
      const sy = Math.max(0, cropAtFrame.y);
      const sw = Math.min(cropAtFrame.width, vW - sx);
      const sh = Math.min(cropAtFrame.height, vH - sy);

      const zoom = cropAtFrame.zoom || 1.0;
      const dw = targetWidth * zoom;
      const dh = targetHeight * zoom;
      const dx = (targetWidth - dw) / 2;
      const dy = (targetHeight - dh) / 2;

      if (sw > 0 && sh > 0) {
        try {
          ctx.drawImage(videoEl, sx, sy, sw, sh, dx, dy, dw, dh);
        } catch {
          // ignore
        }
      }
      ctx.restore();

      // Vignette
      if (effects.vignette > 0) {
        ctx.save();
        const radial = ctx.createRadialGradient(
          targetWidth / 2,
          targetHeight / 2,
          targetWidth * 0.3,
          targetWidth / 2,
          targetHeight / 2,
          targetHeight * 0.7
        );
        radial.addColorStop(0, 'rgba(0,0,0,0)');
        radial.addColorStop(1, `rgba(0,0,0,${effects.vignette / 100})`);
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.restore();
      }

      // Render Subtitles
      if (burnSubtitles) {
        const activeSub = subtitles.find(
          (s) => globalVideoTime >= s.start && globalVideoTime <= s.end
        );
        if (activeSub) {
          const activeWord = activeSub.words?.find(
            (w) => globalVideoTime >= w.start && globalVideoTime <= w.end
          );
          renderBurnedSubtitle(ctx, targetWidth, targetHeight, activeSub, activeWord, captionStyle);
        }
      }

      // Render Text Overlays
      textOverlays.forEach((overlay) => {
        if (globalVideoTime >= overlay.startTime && globalVideoTime <= overlay.endTime) {
          renderBurnedOverlay(ctx, targetWidth, targetHeight, overlay);
        }
      });

      const percent = 10 + Math.round((frame / totalFrames) * 85);
      onProgress(percent, `Frame ${frame + 1}/${totalFrames} (${percent}%)...`);

      // 4ms slice to allow GC and browser responsiveness
      await new Promise((r) => setTimeout(r, 4));
    }

    onProgress(96, 'Saving MP4 container...');
    recorder.stop();

    const finalBlob = await recordingPromise;
    const cleanSegName = segment.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const fileName = `clipforge_${cleanSegName}_${exportSettings.aspectRatio.replace(':', 'by')}.mp4`;
    const finalUrl = createManagedObjectURL(finalBlob);

    onProgress(100, 'Done!');
    return { blob: finalBlob, url: finalUrl, fileName };
  } finally {
    // Rigorous Memory & Resource Cleanup (Critical for 3-hour videos with 360 shorts!)
    try {
      combinedStream.getTracks().forEach((t) => t.stop());
      canvasStream.getTracks().forEach((t) => t.stop());
      if (audioDestination) {
        audioDestination.stream.getTracks().forEach((t) => t.stop());
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      videoEl.src = '';
      videoEl.load();
      ctx.clearRect(0, 0, targetWidth, targetHeight);
    } catch {
      // ignore
    }
  }
}

function renderBurnedSubtitle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sub: SubtitleItem,
  activeWord: { word: string } | undefined,
  style: CaptionStyle
) {
  ctx.save();
  const y = (h * style.yOffset) / 100;
  const fontSize = Math.round((style.fontSize * w) / 540);

  ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textToDraw = style.uppercase ? sub.text.toUpperCase() : sub.text;

  if (style.backgroundColor && style.backgroundColor !== 'transparent') {
    const metrics = ctx.measureText(textToDraw);
    const padX = fontSize * 0.4;
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize * 1.3;
    ctx.fillStyle = style.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(w / 2 - boxW / 2, y - boxH / 2, boxW, boxH, 12);
    ctx.fill();
  }

  if (style.shadowBlur > 0) {
    ctx.shadowColor = style.shadowColor;
    ctx.shadowBlur = style.shadowBlur * 2;
  }

  if (style.outlineWidth > 0 && style.outlineColor !== 'transparent') {
    ctx.strokeStyle = style.outlineColor;
    ctx.lineWidth = Math.round((style.outlineWidth * w) / 540);
    ctx.lineJoin = 'round';
    ctx.strokeText(textToDraw, w / 2, y);
  }

  if (style.animation === 'karaoke' && sub.words && sub.words.length > 0) {
    const words = sub.words.map((wd) => ({
      ...wd,
      displayWord: style.uppercase ? wd.word.toUpperCase() : wd.word,
    }));
    const totalWordsWidth = words.reduce(
      (sum, wd) => sum + ctx.measureText(wd.displayWord + ' ').width,
      0
    );
    let startX = w / 2 - totalWordsWidth / 2;

    words.forEach((wd) => {
      const isCurrent = activeWord && wd.word === activeWord.word;
      const wordText = wd.displayWord + ' ';
      const wordWidth = ctx.measureText(wordText).width;

      ctx.fillStyle = isCurrent ? style.highlightColor : style.textColor;
      ctx.fillText(wordText, startX + wordWidth / 2, y);
      startX += wordWidth;
    });
  } else {
    ctx.fillStyle = style.textColor;
    ctx.fillText(textToDraw, w / 2, y);
  }

  ctx.restore();
}

function renderBurnedOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  overlay: TextOverlay
) {
  ctx.save();
  const x = (w * overlay.x) / 100;
  const y = (h * overlay.y) / 100;
  const fontSize = Math.round((overlay.fontSize * w) / 540);

  ctx.font = `${overlay.fontWeight} ${fontSize}px ${overlay.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = overlay.opacity;

  if (overlay.backgroundColor && overlay.backgroundColor !== 'transparent') {
    const metrics = ctx.measureText(overlay.text);
    const pad = overlay.padding * 2;
    const boxW = metrics.width + pad * 2;
    const boxH = fontSize * 1.4;
    ctx.fillStyle = overlay.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(x - boxW / 2, y - boxH / 2, boxW, boxH, overlay.borderRadius);
    ctx.fill();
  }

  ctx.fillStyle = overlay.color;
  ctx.fillText(overlay.text, x, y);
  ctx.restore();
}
