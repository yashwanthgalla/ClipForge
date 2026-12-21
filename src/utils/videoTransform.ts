import { CropRect, VideoEffects } from '../types/video';

export function normalizeAngle(angle: number): number {
  const rounded = Math.round(angle);
  return ((rounded % 360) + 360) % 360;
}

export function normalizeSignedAngle(angle: number): number {
  let a = ((Math.round(angle) + 180) % 360 + 360) % 360 - 180;
  if (a === -180 && angle > 0) a = 180;
  return a;
}

/**
 * Draws the blurred background video with matching rotation and flips,
 * scaled to guarantee full canvas coverage at any angle.
 */
export function drawTransformedBackground(
  ctx: CanvasRenderingContext2D,
  videoEl: HTMLVideoElement,
  targetW: number,
  targetH: number,
  effects: Pick<VideoEffects, 'rotation' | 'flipHorizontal' | 'flipVertical'>
) {
  const vW = videoEl.videoWidth || 1280;
  const vH = videoEl.videoHeight || 720;
  const rad = ((effects.rotation || 0) * Math.PI) / 180;
  const fx = effects.flipHorizontal ? -1 : 1;
  const fy = effects.flipVertical ? -1 : 1;

  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const reqW = targetW * absCos + targetH * absSin;
  const reqH = targetW * absSin + targetH * absCos;
  const scaleBg = Math.max(reqW / vW, reqH / vH);

  const bgW = vW * scaleBg;
  const bgH = vH * scaleBg;

  ctx.save();
  ctx.filter = 'blur(30px) brightness(0.65)';
  ctx.translate(targetW / 2, targetH / 2);
  ctx.scale(fx, fy);
  ctx.rotate(rad);
  try {
    ctx.drawImage(videoEl, -bgW / 2, -bgH / 2, bgW, bgH);
  } catch {
    ctx.restore();
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, targetW, targetH);
    return;
  }
  ctx.restore();
}

/**
 * Draws the foreground video frame with crop, zoom, rotation, and flips.
 * Uses identical math for both live preview and batch export.
 */
export function drawTransformedForeground(
  ctx: CanvasRenderingContext2D,
  videoEl: HTMLVideoElement,
  targetW: number,
  targetH: number,
  crop: CropRect,
  effects: Pick<VideoEffects, 'rotation' | 'flipHorizontal' | 'flipVertical'>
) {
  const vW = videoEl.videoWidth || 1280;
  const vH = videoEl.videoHeight || 720;
  const angle = effects.rotation || 0;
  const norm = normalizeAngle(angle);
  const rad = (angle * Math.PI) / 180;
  const fx = effects.flipHorizontal ? -1 : 1;
  const fy = effects.flipVertical ? -1 : 1;
  const zoom = crop.zoom || 1.0;

  ctx.translate(targetW / 2, targetH / 2);
  ctx.scale(fx, fy);
  ctx.rotate(rad);

  const isQuarterTurn = norm === 90 || norm === 270;

  if (isQuarterTurn) {
    // When rotated 90°/270°, fit the full source frame cleanly into the rotated output bounds
    const scale = Math.min(targetW / vH, targetH / vW) * zoom;
    const dw = vW * scale;
    const dh = vH * scale;
    try {
      ctx.drawImage(videoEl, 0, 0, vW, vH, -dw / 2, -dh / 2, dw, dh);
    } catch {
      // ignore draw errors while decoding
    }
    return;
  }

  const sx = Math.max(0, crop.x);
  const sy = Math.max(0, crop.y);
  const sw = Math.min(crop.width || vW, vW - sx);
  const sh = Math.min(crop.height || vH, vH - sy);

  if (sw > 0 && sh > 0) {
    const dw = targetW * zoom;
    const dh = targetH * zoom;
    try {
      ctx.drawImage(videoEl, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    } catch {
      // ignore draw errors while decoding
    }
  }
}
