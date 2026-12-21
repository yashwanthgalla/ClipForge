import type { TextOverlay } from '../types/video';
import type { ClipSegment } from '../types/timeline';

export function splitVideo(duration: number): ClipSegment[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const clips: ClipSegment[] = [];
  for (let start = 0; start < duration; start += 30) {
    if (start && duration - start < 1.5) {
      clips[clips.length - 1].end = duration;
      break;
    }
    const number = clips.length + 1;
    clips.push({ id: 'clip-' + number, name: 'Clip ' + String(number).padStart(2, '0'),
      start, end: Math.min(start + 30, duration), color: '#b8a1ff' });
  }
  return clips;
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
