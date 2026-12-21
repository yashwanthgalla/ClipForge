import { ThumbnailFrame } from '../../types/timeline';

/**
 * Extracts a sequence of thumbnail frames across the video duration for filmstrip preview.
 * Highly optimized with fast timeouts for long (up to 3 hours) videos.
 */
export async function generateThumbnails(
  videoUrl: string,
  duration: number,
  count = 10
): Promise<ThumbnailFrame[]> {
  if (!duration || duration <= 0) return [];

  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';

  await new Promise<void>((resolve) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => resolve();
    setTimeout(resolve, 1000);
  });

  const canvas = document.createElement('canvas');
  canvas.width = 100;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const thumbnails: ThumbnailFrame[] = [];
  const safeCount = Math.min(10, count);
  const step = duration / safeCount;

  for (let i = 0; i < safeCount; i++) {
    const time = Math.min(i * step, Math.max(0, duration - 0.5));
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          resolve();
        }
      };

      video.currentTime = time;
      video.onseeked = () => {
        try {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          thumbnails.push({
            time,
            dataUrl: canvas.toDataURL('image/jpeg', 0.5),
          });
        } catch {
          // ignore
        }
        finish();
      };
      // 200ms timeout to prevent hanging on massive 3h seeks
      setTimeout(finish, 200);
    });
  }

  // Cleanup video element
  video.src = '';
  video.load();

  return thumbnails;
}
