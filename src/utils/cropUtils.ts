import { CropKeyframe, CropRect } from '../types/video';

/**
 * Interpolates crop rectangle for a given timestamp based on available keyframes
 */
export function interpolateCropAtTime(
  keyframes: CropKeyframe[],
  currentTime: number,
  fallbackCrop: CropRect
): CropRect {
  if (!keyframes || keyframes.length === 0) {
    return fallbackCrop;
  }

  if (keyframes.length === 1) {
    return keyframes[0].crop;
  }

  // Sort keyframes by time
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);

  if (currentTime <= sorted[0].time) {
    return sorted[0].crop;
  }

  if (currentTime >= sorted[sorted.length - 1].time) {
    return sorted[sorted.length - 1].crop;
  }

  // Find surrounding keyframes
  let prev = sorted[0];
  let next = sorted[1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (currentTime >= sorted[i].time && currentTime <= sorted[i + 1].time) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const range = next.time - prev.time;
  if (range <= 0.001) return prev.crop;

  // Smooth ease-in-out cosine interpolation
  const t = (currentTime - prev.time) / range;
  const easeT = (1 - Math.cos(t * Math.PI)) / 2;

  const lerp = (a: number, b: number) => a + (b - a) * easeT;

  return {
    x: Math.round(lerp(prev.crop.x, next.crop.x)),
    y: Math.round(lerp(prev.crop.y, next.crop.y)),
    width: Math.round(lerp(prev.crop.width, next.crop.width)),
    height: Math.round(lerp(prev.crop.height, next.crop.height)),
    zoom: Number(lerp(prev.crop.zoom, next.crop.zoom).toFixed(2)),
    rotation: prev.crop.rotation,
  };
}
