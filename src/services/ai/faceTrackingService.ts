import { CropKeyframe, CropRect } from '../../types/video';
import { clampCropToVideo } from '../../utils/aspectRatioUtils';

interface DetectedFace {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Detects face in a video frame using browser FaceDetector API if available,
 * or color/luminance saliency centroid algorithm as robust browser fallback
 */
export async function detectFaceInFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): Promise<DetectedFace | null> {
  // 1. Try native Shape Detection API (Chrome / Edge)
  if ('FaceDetector' in window) {
    try {
      const detector = new (window as unknown as { FaceDetector: new (opts?: { fastMode?: boolean }) => { detect: (src: ImageBitmapSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>> } }).FaceDetector({ fastMode: true });
      const faces = await detector.detect(video);
      if (faces && faces.length > 0) {
        const box = faces[0].boundingBox;
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        };
      }
    } catch {
      // Fall through to computer vision fallback
    }
  }

  // 2. High-performance Computer Vision Saliency & Skin-Tone Detector on Canvas
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const w = 160;
  const h = 90;
  canvas.width = w;
  canvas.height = h;

  try {
    ctx.drawImage(video, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let totalWeight = 0;
    let weightedX = 0;
    let weightedY = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // Skin tone / Face color heuristic in RGB space
      // R > 95, G > 40, B > 20 and R > G and R > B and |R - G| > 15
      const isSkin =
        r > 80 &&
        g > 30 &&
        b > 20 &&
        r > g &&
        r > b &&
        r - g > 12 &&
        Math.abs(r - g) < 140;

      if (isSkin) {
        const pixelIdx = i / 4;
        const px = pixelIdx % w;
        const py = Math.floor(pixelIdx / w);

        // Center bias
        const distFromCenter = Math.hypot(px - w / 2, py - h / 2);
        const weight = 1 / (1 + distFromCenter * 0.05);

        totalWeight += weight;
        weightedX += px * weight;
        weightedY += py * weight;
      }
    }

    if (totalWeight > 20) {
      const normCenterX = (weightedX / totalWeight) / w;
      const normCenterY = (weightedY / totalWeight) / h;

      const videoW = video.videoWidth || 1280;
      const videoH = video.videoHeight || 720;
      const faceSize = videoH * 0.28;

      return {
        x: normCenterX * videoW - faceSize / 2,
        y: normCenterY * videoH - faceSize / 2,
        width: faceSize,
        height: faceSize,
      };
    }
  } catch {
    // Ignore cross-origin canvas read errors
  }

  return null;
}

/**
 * Runs face detection across the video duration to generate tracking keyframes
 */
export async function generateAutoFaceTrackingKeyframes(
  videoUrl: string,
  duration: number,
  baseCrop: CropRect,
  videoWidth: number,
  videoHeight: number,
  onProgress?: (progress: number) => void
): Promise<CropKeyframe[]> {
  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.crossOrigin = 'anonymous';

  await new Promise<void>((res) => {
    video.onloadeddata = () => res();
    video.onerror = () => res();
  });

  const canvas = document.createElement('canvas');
  const keyframes: CropKeyframe[] = [];
  const sampleInterval = 1.0; // sample every 1 second
  const totalSamples = Math.floor(duration / sampleInterval);

  for (let i = 0; i < totalSamples; i++) {
    const time = i * sampleInterval;
    await new Promise<void>((resolve) => {
      video.currentTime = time;
      video.onseeked = async () => {
        const face = await detectFaceInFrame(video, canvas);
        if (face) {
          // Center crop horizontally around face
          const faceCenterX = face.x + face.width / 2;
          const targetCropX = Math.round(faceCenterX - baseCrop.width / 2);
          const adjustedCrop = clampCropToVideo(
            {
              ...baseCrop,
              x: targetCropX,
            },
            videoWidth,
            videoHeight
          );

          keyframes.push({
            id: 'kf_face_' + i,
            time,
            crop: adjustedCrop,
          });
        }
        resolve();
      };
      setTimeout(resolve, 250);
    });

    if (onProgress) {
      onProgress(Math.round(((i + 1) / totalSamples) * 100));
    }
  }

  return keyframes;
}
