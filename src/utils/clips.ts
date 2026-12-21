import type { TextOverlay } from '../types/video';
import type { ClipSegment } from '../types/timeline';

export function splitVideo(duration: number, chunkSeconds = 30): ClipSegment[] {
  const step = Math.max(5, Math.min(600, Math.round(chunkSeconds) || 30));
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const clips: ClipSegment[] = [];
  for (let start = 0; start < duration; start += step) {
    if (start && duration - start < 1.5) {
      clips[clips.length - 1].end = duration;
      break;
    }
    const number = clips.length + 1;
    clips.push({
      id: 'clip-' + number,
      name: 'Clip ' + String(number).padStart(2, '0'),
      start,
      end: Math.min(start + step, duration),
      color: '#b8a1ff',
    });
  }
  return clips;
}

/**
 * Parses seconds ("45", "12.5") or timestamps ("1:30", "01:02:15") into seconds.
 */
export function parseClockInput(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) {
    const val = Number(text);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }
  const parts = text.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  let total = 0;
  for (let i = 0; i < parts.length; i++) {
    if (!/^\d+(\.\d+)?$/.test(parts[i])) return null;
    total = total * 60 + Number(parts[i]);
  }
  return Number.isFinite(total) && total >= 0 ? total : null;
}

export function partLabel(headline: string, numbered: boolean, number: number) {
  return [headline.trim(), numbered ? 'PART ' + number : ''].filter(Boolean).join(' • ');
}

export const defaultTitle = {
  enabled: false, number: true, text: '', x: 50, y: 18, fontSize: 36, fontFamily: 'Inter, sans-serif',
  color: '#ffffff', backgroundColor: 'rgba(8,8,12,.75)', fontWeight: '800', opacity: 1,
  padding: 13, borderRadius: 8, id: 'batch-headline', startTime: 0, endTime: Infinity,
};
export type Title = TextOverlay & { enabled: boolean; number: boolean };
