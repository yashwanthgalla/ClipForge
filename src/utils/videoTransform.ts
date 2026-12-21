import type { CropRect, VideoEffects } from '../types/video';

export function normalizeAngle(angle: number): number {
  const rounded = Math.round(angle);
  return ((rounded % 360) + 360) % 360;
}

export function normalizeSignedAngle(angle: number): number {
  let a = ((Math.round(angle) + 180) % 360 + 360) % 360 - 180;
  if (a === -180 && angle > 0) a = 180;
  return a;
}

// Source-space bounds of the canvas for Crop and Blur. For a fit, use the
// same calculation in reverse to bound the rotated video on the canvas.
export function rotatedBounds(width: number, height: number, angle: number) {
  const rad = angle * Math.PI / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return { width: width * cos + height * sin, height: width * sin + height * cos };
}

function transform(ctx: CanvasRenderingContext2D, effects: VideoEffects) {
  ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
  ctx.scale(effects.flipHorizontal ? -1 : 1, effects.flipVertical ? -1 : 1);
  ctx.rotate(effects.rotation * Math.PI / 180);
}

export function drawTransformedBackground(
  ctx: CanvasRenderingContext2D, source: CanvasImageSource, vw: number, vh: number, effects: VideoEffects,
) {
  const { width, height } = ctx.canvas;
  const bounds = rotatedBounds(width, height, effects.rotation);
  const scale = Math.max(bounds.width / vw, bounds.height / vh) * 1.1;
  ctx.save();
  transform(ctx, effects);
  ctx.filter = 'blur(' + width / 35 + 'px) brightness(67%)';
  ctx.drawImage(source, -vw * scale / 2, -vh * scale / 2, vw * scale, vh * scale);
  ctx.restore();
}

export function drawTransformedForeground(
  ctx: CanvasRenderingContext2D, source: CanvasImageSource, vw: number, vh: number,
  crop: CropRect, effects: VideoEffects,
) {
  const { width, height } = ctx.canvas;
  ctx.save();
  transform(ctx, effects);
  if (effects.backgroundMode === 'fill') {
    const bounds = rotatedBounds(width, height, effects.rotation);
    const dw = bounds.width * (crop.zoom || 1);
    const dh = bounds.height * (crop.zoom || 1);
    ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, -dw / 2, -dh / 2, dw, dh);
  } else {
    const bounds = rotatedBounds(vw, vh, effects.rotation);
    const scale = Math.min(width / bounds.width, height / bounds.height);
    ctx.drawImage(source, -vw * scale / 2, -vh * scale / 2, vw * scale, vh * scale);
  }
  ctx.restore();
}
