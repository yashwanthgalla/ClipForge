import { rotatedBounds } from './videoTransform';
import type { AspectRatioType, CropRect } from '../types/video';

export const ASPECT_RATIOS: Record<AspectRatioType, { label: string; ratio: number; description: string; width: number; height: number }> = {
  '9:16': { label: '9:16', ratio: 9 / 16, description: 'TikTok / Reels / Shorts', width: 1080, height: 1920 },
  '1:1': { label: '1:1', ratio: 1 / 1, description: 'Square / Instagram Post', width: 1080, height: 1080 },
  '4:5': { label: '4:5', ratio: 4 / 5, description: 'Portrait / Instagram Feed', width: 1080, height: 1350 },
  '16:9': { label: '16:9', ratio: 16 / 9, description: 'Landscape / YouTube', width: 1920, height: 1080 },
  'custom': { label: 'Custom', ratio: 9 / 16, description: 'Freeform Crop', width: 1080, height: 1920 },
};

/**
 * Computes an initial centered crop rect that matches target aspect ratio within video bounds
 */
export function computeInitialCrop(
  videoWidth: number,
  videoHeight: number,
  aspectRatioType: AspectRatioType,
  rotation = 0,
): CropRect {
  if (!videoWidth || !videoHeight) {
    return { x: 0, y: 0, width: 720, height: 1280, zoom: 1.0, rotation: 0 };
  }

  const target = ASPECT_RATIOS[aspectRatioType];
  const bounds = rotatedBounds(target.width, target.height, rotation);
  const targetRatio = bounds.width / bounds.height;
  const videoRatio = videoWidth / videoHeight;

  let cropW: number;
  let cropH: number;

  if (targetRatio < videoRatio) {
    // Target is narrower (e.g. 9:16 in 16:9 video): max height
    cropH = videoHeight;
    cropW = Math.round(cropH * targetRatio);
  } else {
    // Target is wider or equal: max width
    cropW = videoWidth;
    cropH = Math.round(cropW / targetRatio);
  }

  // Ensure within video dimensions
  cropW = Math.min(cropW, videoWidth);
  cropH = Math.min(cropH, videoHeight);

  // Center horizontally and vertically
  const x = Math.round((videoWidth - cropW) / 2);
  const y = Math.round((videoHeight - cropH) / 2);

  return {
    x,
    y,
    width: cropW,
    height: cropH,
    zoom: 1.0,
    rotation: 0,
  };
}

/**
 * Clamp crop rect to stay strictly within video boundaries
 */
export function clampCropToVideo(
  crop: CropRect,
  videoWidth: number,
  videoHeight: number
): CropRect {
  const width = Math.min(Math.max(50, crop.width), videoWidth);
  const height = Math.min(Math.max(50, crop.height), videoHeight);
  const x = Math.min(Math.max(0, crop.x), videoWidth - width);
  const y = Math.min(Math.max(0, crop.y), videoHeight - height);

  return {
    ...crop,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}
