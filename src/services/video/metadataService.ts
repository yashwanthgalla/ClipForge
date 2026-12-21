import { VideoMetadata } from '../../types/video';
import { createManagedObjectURL } from '../../utils/memoryUtils';

/**
 * Extracts comprehensive metadata from a video File or Blob
 */
export async function extractVideoMetadata(file: File | Blob, customName?: string): Promise<VideoMetadata> {
  const url = createManagedObjectURL(file);

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.src = url;
    video.muted = true;
    video.playsInline = true;

    let resolved = false;

    const onReady = () => {
      if (resolved) return;
      
      const duration = video.duration || 10;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;
      const aspectRatio = width / height;
      const fps = 30;

      const name = (file as File).name || customName || 'imported_video.mp4';
      const size = file.size || 0;
      const type = file.type || 'video/mp4';

      resolved = true;
      resolve({
        name,
        size,
        type,
        duration,
        width,
        height,
        aspectRatio,
        fps,
        url,
        file: file instanceof File ? file : undefined,
      });
    };

    video.onloadeddata = () => {
      // Seek slightly to ensure frame is decoded
      try {
        video.currentTime = 0.001;
      } catch {
        // ignore
      }
      onReady();
    };

    video.onloadedmetadata = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        onReady();
      }
    };

    video.oncanplay = onReady;

    video.onerror = () => {
      if (!resolved) {
        reject(new Error('Failed to load video file. Please check format (MP4, WebM, MOV supported).'));
      }
    };

    // Timeout safety fallback after 5s
    setTimeout(() => {
      if (!resolved) {
        onReady();
      }
    }, 5000);
  });
}
