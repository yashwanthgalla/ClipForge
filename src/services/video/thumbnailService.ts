import type { ClipSegment } from '../../types/timeline';

// Seek through the visible page only. Changing pages releases its decoder.
export function loadClipFrames(url: string, clips: ClipSegment[], show: (id: string, image: string) => void) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let index = 0;
  function release() {
    v.onseeked = v.onloadeddata = v.onerror = null;
    v.removeAttribute('src');
    v.load();
  }
  function next() {
    const clip = clips[index];
    if (!clip) return release();
    v.currentTime = clip.start + Math.min(.5, (clip.end - clip.start) / 2);
  }
  v.onloadeddata = () => {
    const scale = 240 / Math.max(v.videoWidth, v.videoHeight);
    canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
    v.onseeked = () => {
      if (ctx && v.readyState >= 2) {
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        show(clips[index].id, canvas.toDataURL('image/jpeg', .8));
      }
      index++;
      next();
    };
    next();
  };
  v.onerror = release;
  v.src = url;
  return release;
}
