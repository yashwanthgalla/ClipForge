import React, { useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { useCaptionsStore } from '../../store/captionsStore';
import { SafeZoneGuide } from './SafeZoneGuide';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';

interface PortraitPreviewProps {
  videoElement: HTMLVideoElement | null;
}

export const PortraitPreview: React.FC<PortraitPreviewProps> = ({ videoElement }) => {
  const {
    crop,
    effects,
    aspectRatio,
    safeZone,
    currentTime,
    textOverlays,
  } = useEditorStore();

  const { subtitles, style: captionStyle, enabled: captionsEnabled } = useCaptionsStore();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number | null>(null);

  const targetConfig = ASPECT_RATIOS[aspectRatio] || ASPECT_RATIOS['9:16'];
  const targetW = targetConfig.width;
  const targetH = targetConfig.height;

  // Active subtitle for current timestamp
  const activeSubtitle = subtitles.find(
    (s) => currentTime >= s.start && currentTime <= s.end
  );

  // Active word in karaoke subtitle
  const activeWord = activeSubtitle?.words?.find(
    (w) => currentTime >= w.start && currentTime <= w.end
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let isSubscribed = true;

    const render = () => {
      if (!isSubscribed) return;

      // 1. Clear canvas
      ctx.clearRect(0, 0, targetW, targetH);

      const hasVideo =
        videoElement &&
        (videoElement.readyState >= 1 || videoElement.videoWidth > 0);

      if (hasVideo && videoElement) {
        // Kick start frame decoding if at 0
        if (videoElement.currentTime === 0) {
          try {
            videoElement.currentTime = 0.001;
          } catch {
            // ignore
          }
        }

        // 2. Render Background Mode
        if (effects.backgroundMode === 'blur') {
          ctx.save();
          ctx.filter = 'blur(30px) brightness(0.65)';
          const scaleBg = Math.max(
            targetW / (videoElement.videoWidth || 1280),
            targetH / (videoElement.videoHeight || 720)
          );
          const bgW = (videoElement.videoWidth || 1280) * scaleBg;
          const bgH = (videoElement.videoHeight || 720) * scaleBg;
          const bgX = (targetW - bgW) / 2;
          const bgY = (targetH - bgH) / 2;
          try {
            ctx.drawImage(videoElement, bgX, bgY, bgW, bgH);
          } catch {
            // fallback black
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, targetW, targetH);
          }
          ctx.restore();
        } else if (effects.backgroundMode === 'color') {
          ctx.fillStyle = effects.backgroundColor || '#000000';
          ctx.fillRect(0, 0, targetW, targetH);
        } else {
          // Pure black background
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, targetW, targetH);
        }

        // 3. Render Cropped Video
        ctx.save();

        // Apply visual effects filter
        const brightness = 100 + effects.brightness;
        const contrast = 100 + effects.contrast;
        const saturation = 100 + effects.saturation;
        let filterStr = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;

        if (effects.blur > 0) {
          filterStr += ` blur(${effects.blur}px)`;
        }

        if (effects.filterPreset === 'vibrant') {
          filterStr += ' saturate(140%) contrast(110%)';
        } else if (effects.filterPreset === 'cinema') {
          filterStr += ' contrast(115%) brightness(95%) sepia(20%)';
        } else if (effects.filterPreset === 'moody') {
          filterStr += ' contrast(125%) brightness(90%) saturate(80%)';
        } else if (effects.filterPreset === 'warm') {
          filterStr += ' sepia(30%) saturate(120%)';
        } else if (effects.filterPreset === 'cool') {
          filterStr += ' hue-rotate(180deg) saturate(90%)';
        } else if (effects.filterPreset === 'bw') {
          filterStr += ' grayscale(100%) contrast(120%)';
        }

        ctx.filter = filterStr;

        // Source crop rectangle
        const vW = videoElement.videoWidth || 1280;
        const vH = videoElement.videoHeight || 720;
        const sx = Math.max(0, crop.x);
        const sy = Math.max(0, crop.y);
        const sw = Math.min(crop.width || vW, vW - sx);
        const sh = Math.min(crop.height || vH, vH - sy);

        // Zoom calculation
        const zoom = crop.zoom || 1.0;
        const dw = targetW * zoom;
        const dh = targetH * zoom;
        const dx = (targetW - dw) / 2;
        const dy = (targetH - dh) / 2;

        if (sw > 0 && sh > 0) {
          try {
            ctx.drawImage(videoElement, sx, sy, sw, sh, dx, dy, dw, dh);
          } catch {
            // ignore
          }
        }
        ctx.restore();

        // 4. Vignette Effect
        if (effects.vignette > 0) {
          ctx.save();
          const radial = ctx.createRadialGradient(
            targetW / 2,
            targetH / 2,
            targetW * 0.3,
            targetW / 2,
            targetH / 2,
            targetH * 0.7
          );
          radial.addColorStop(0, 'rgba(0,0,0,0)');
          radial.addColorStop(1, `rgba(0,0,0,${effects.vignette / 100})`);
          ctx.fillStyle = radial;
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.restore();
        }

        // 5. Render Burned Subtitles on Canvas
        if (captionsEnabled && activeSubtitle) {
          renderSubtitleOnCanvas(ctx, targetW, targetH, activeSubtitle, activeWord, captionStyle);
        }

        // 6. Render Text Overlays
        textOverlays.forEach((overlay) => {
          if (currentTime >= overlay.startTime && currentTime <= overlay.endTime) {
            renderTextOverlay(ctx, targetW, targetH, overlay);
          }
        });
      } else {
        // Initial Loading preview placeholder
        ctx.fillStyle = '#121215';
        ctx.fillRect(0, 0, targetW, targetH);

        ctx.fillStyle = '#a855f7';
        ctx.font = 'bold 24px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡ ClipForge Studio', targetW / 2, targetH / 2 - 20);

        ctx.fillStyle = '#71717a';
        ctx.font = '16px -apple-system, sans-serif';
        ctx.fillText('Decoding video stream...', targetW / 2, targetH / 2 + 20);
      }

      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      isSubscribed = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [
    videoElement,
    crop,
    effects,
    targetW,
    targetH,
    captionsEnabled,
    activeSubtitle,
    activeWord,
    captionStyle,
    textOverlays,
    currentTime,
  ]);

  return (
    <div className="relative flex items-center justify-center h-full w-full p-2 select-none">
      <div
        style={{ aspectRatio: `${targetW} / ${targetH}` }}
        className="relative max-h-full max-w-full rounded-xl overflow-hidden shadow-2xl border border-zinc-800 bg-black flex items-center justify-center"
      >
        <canvas
          ref={canvasRef}
          width={targetW}
          height={targetH}
          className="w-full h-full object-contain"
        />

        {/* Safe Zone Overlay */}
        <SafeZoneGuide type={safeZone} />

        {/* Top resolution label */}
        <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded bg-black/60 backdrop-blur border border-white/10 text-[10px] font-mono text-zinc-300">
          Portrait Output ({targetW}×{targetH})
        </div>
      </div>
    </div>
  );
};

function renderSubtitleOnCanvas(
  ctx: CanvasRenderingContext2D,
  targetW: number,
  targetH: number,
  subtitle: { text: string; words?: { word: string; start: number; end: number }[] },
  activeWord: { word: string } | undefined,
  style: ReturnType<typeof useCaptionsStore.getState>['style']
) {
  ctx.save();
  const y = (targetH * style.yOffset) / 100;
  const fontSize = Math.round((style.fontSize * targetW) / 540);

  ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textToDraw = style.uppercase ? subtitle.text.toUpperCase() : subtitle.text;

  // Background box if configured
  if (style.backgroundColor && style.backgroundColor !== 'transparent') {
    const metrics = ctx.measureText(textToDraw);
    const padX = fontSize * 0.4;
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize * 1.3;

    ctx.fillStyle = style.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(targetW / 2 - boxW / 2, y - boxH / 2, boxW, boxH, 12);
    ctx.fill();
  }

  // Shadow
  if (style.shadowBlur > 0) {
    ctx.shadowColor = style.shadowColor;
    ctx.shadowBlur = style.shadowBlur * 2;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
  }

  // Text Stroke / Outline
  if (style.outlineWidth > 0 && style.outlineColor !== 'transparent') {
    ctx.strokeStyle = style.outlineColor;
    ctx.lineWidth = Math.round((style.outlineWidth * targetW) / 540);
    ctx.lineJoin = 'round';
    ctx.strokeText(textToDraw, targetW / 2, y);
  }

  // Draw Text / Karaoke highlighting
  if (style.animation === 'karaoke' && subtitle.words && subtitle.words.length > 0) {
    const words = subtitle.words.map((w) => ({
      ...w,
      displayWord: style.uppercase ? w.word.toUpperCase() : w.word,
    }));
    const totalWordsWidth = words.reduce(
      (sum, w) => sum + ctx.measureText(w.displayWord + ' ').width,
      0
    );

    let startX = targetW / 2 - totalWordsWidth / 2;

    words.forEach((w) => {
      const isCurrent = activeWord && w.word === activeWord.word;
      const wordText = w.displayWord + ' ';
      const wordWidth = ctx.measureText(wordText).width;

      ctx.fillStyle = isCurrent ? style.highlightColor : style.textColor;

      if (isCurrent) {
        ctx.save();
        ctx.shadowColor = style.highlightColor;
        ctx.shadowBlur = 16;
        ctx.fillText(wordText, startX + wordWidth / 2, y);
        ctx.restore();
      } else {
        ctx.fillText(wordText, startX + wordWidth / 2, y);
      }

      startX += wordWidth;
    });
  } else {
    // Standard caption
    ctx.fillStyle = style.textColor;
    ctx.fillText(textToDraw, targetW / 2, y);
  }

  ctx.restore();
}

function renderTextOverlay(
  ctx: CanvasRenderingContext2D,
  targetW: number,
  targetH: number,
  overlay: ReturnType<typeof useEditorStore.getState>['textOverlays'][0]
) {
  ctx.save();
  const x = (targetW * overlay.x) / 100;
  const y = (targetH * overlay.y) / 100;
  const scaledFontSize = Math.round((overlay.fontSize * targetW) / 540);

  ctx.font = `${overlay.fontWeight} ${scaledFontSize}px ${overlay.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = overlay.opacity;

  // Background
  if (overlay.backgroundColor && overlay.backgroundColor !== 'transparent') {
    const metrics = ctx.measureText(overlay.text);
    const pad = overlay.padding * 2;
    const w = metrics.width + pad * 2;
    const h = scaledFontSize * 1.4;
    ctx.fillStyle = overlay.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, overlay.borderRadius);
    ctx.fill();
  }

  // Text
  ctx.fillStyle = overlay.color;
  ctx.fillText(overlay.text, x, y);
  ctx.restore();
}
