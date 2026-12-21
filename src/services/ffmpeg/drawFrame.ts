import { drawTransformedBackground, drawTransformedForeground } from '../../utils/videoTransform';
import type { VideoSample } from 'mediabunny';
import type { CropRect, TextOverlay, VideoEffects } from '../../types/video';
import type { SubtitleItem, CaptionStyle } from '../../types/captions';

export const filters: Record<string, string> = {
  none: '', vibrant: 'saturate(145%) contrast(108%)', cinema: 'contrast(115%) brightness(96%) sepia(22%)',
  moody: 'contrast(125%) brightness(82%) saturate(70%)', warm: 'sepia(32%) saturate(127%)',
  cool: 'hue-rotate(180deg) saturate(90%)', bw: 'grayscale(100%) contrast(115%)',
};

export type Bounds = { left: number; top: number; width: number; height: number };

// The preview and recorder must use identical geometry, filters and text metrics.
export function drawFrame(
  ctx: CanvasRenderingContext2D, frame: HTMLVideoElement | VideoSample, crop: CropRect,
  effects: VideoEffects, time: number, overlays: TextOverlay[],
  subtitles: SubtitleItem[], style: CaptionStyle,
): Bounds | undefined {
  const { width: w, height: h } = ctx.canvas;
  const video = frame instanceof HTMLVideoElement;
  const vw = video ? frame.videoWidth : frame.displayWidth;
  const vh = video ? frame.videoHeight : frame.displayHeight;
  if (!vw || !vh || (video && frame.readyState < 2)) return;
  const source = video ? frame : frame.toCanvasImageSource();
  const mode = effects.backgroundMode;
  ctx.fillStyle = mode === 'color' ? effects.backgroundColor : '#000';
  ctx.fillRect(0, 0, w, h);
  if (mode === 'blur' && (effects.rotation || Math.abs(vw / vh - w / h) > .001)) {
    drawTransformedBackground(ctx, source, vw, vh, effects);
  }
  ctx.save();
  const { brightness, contrast, saturation, blur, filterPreset } = effects;
  const changes = [
    brightness && 'brightness(' + (100 + brightness) + '%)',
    contrast && 'contrast(' + (100 + contrast) + '%)',
    saturation && 'saturate(' + (100 + saturation) + '%)',
    blur && 'blur(' + blur + 'px)', filters[filterPreset],
  ].filter(Boolean).join(' ');
  ctx.filter = changes || 'none';
  drawTransformedForeground(ctx, source, vw, vh, crop, effects);
  ctx.restore();
  if (effects.vignette > 0) {
    const radial = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)*.3, w/2, h/2, Math.max(w,h)*.7);
    radial.addColorStop(0, 'transparent');
    radial.addColorStop(1, 'rgba(0,0,0,' + effects.vignette / 100 + ')');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);
  }
  const sub = subtitles.find(s => time >= s.start && time <= s.end);
  if (sub) renderBurnedSubtitle(ctx, w, h, sub, sub.words?.find(word => time >= word.start && time <= word.end), style);
  let bounds: Bounds | undefined;
  for (const layer of overlays) {
    if (!layer.text || time < layer.startTime || time > layer.endTime) continue;
    ctx.save();
    const unit = Math.min(w,h) / 540;
    const padding = layer.padding * unit;
    let size = layer.fontSize * unit;
    const font = () => layer.fontWeight + ' ' + size + 'px ' + layer.fontFamily;
    ctx.font = font();
    const maxWidth = w * .94 - 2 * padding;
    size *= Math.min(1, maxWidth / Math.max(1, ctx.measureText(layer.text).width));
    ctx.font = font();
    const bw = Math.min(maxWidth, ctx.measureText(layer.text).width) + 2 * padding;
    const bh = size * 1.36 + padding * .48;
    const x = Math.max(bw / 2, Math.min(w - bw/2, w * layer.x/100));
    const y = Math.max(bh / 2, Math.min(h - bh/2, h * layer.y/100));
    const left = x - bw/2, top = y - bh/2;
    ctx.globalAlpha = layer.opacity;
    ctx.fillStyle = layer.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(left, top, bw, bh, layer.borderRadius * unit);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = layer.color;
    ctx.fillText(layer.text, x, y, maxWidth);
    ctx.restore();
    bounds = { left: left / w, top: top / h, width: bw / w, height: bh / h };
  }
  return bounds;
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
