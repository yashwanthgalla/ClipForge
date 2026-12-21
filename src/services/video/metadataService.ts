import type { VideoMetadata } from '../../types/video';
import { createManagedObjectURL, revokeManagedObjectURL } from '../../utils/memoryUtils';

export function extractVideoMetadata(
  file: File | Blob, customName?: string,
  { signal, maxDuration = Infinity }: { signal?: AbortSignal; maxDuration?: number } = {},
): Promise<VideoMetadata> {
  const url = createManagedObjectURL(file);
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    let seekingEnd = false;

    const timer = setTimeout(() => fail('Timed out reading video. Try a seekable MP4 or WebM.'), 30000);
    function cleanup() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      video.onerror = video.onloadeddata = video.ondurationchange = video.onloadedmetadata = null;
      video.removeAttribute('src');
      video.load();
    }
    function fail(message: string) {
      cleanup();
      revokeManagedObjectURL(url);
      reject(new Error(message));
    }
    function cancel() { fail('Import cancelled.'); }
    function ready() {
      const { duration, videoWidth: width, videoHeight: height } = video;
      // Some browser recordings report Infinity until their final frame is sought.
      if (duration === Infinity && !seekingEnd) {
        seekingEnd = true;
        video.currentTime = 1e9;
        return;
      }
      if (video.readyState < 2) return;
      if (!width || !height) return fail('This file has no playable video track. Try H.264 MP4 or VP9 WebM.');
      if (!Number.isFinite(duration) || duration <= 0) return;
      if (duration > maxDuration) return fail('Choose a video up to ' + maxDuration / 3600 + ' hours long.');
      cleanup();
      resolve({
        name: customName || (file instanceof File && file.name) || 'imported_video.mp4',
        size: file.size, type: file.type, duration, width, height, aspectRatio: width / height,
        fps: 30, url, file: file instanceof File ? file : undefined,
      });
    }
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    video.onerror = () => fail('Your browser could not decode this video. Try H.264 MP4 or VP9 WebM.');
    video.onloadedmetadata = video.ondurationchange = video.onloadeddata = ready;
    video.src = url;
  });
}
