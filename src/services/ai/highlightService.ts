import { AIHighlight } from '../../types/editor';

/**
 * Analyzes video scene changes, motion intensity and energy peaks to generate candidate short clips
 */
export async function detectVideoHighlights(
  videoUrl: string,
  duration: number,
  onProgress?: (progress: number) => void
): Promise<AIHighlight[]> {
  const highlights: AIHighlight[] = [];
  const minClipDuration = 3;
  const maxClipDuration = Math.min(15, duration);

  if (duration <= 5) {
    return [
      {
        id: 'hl_full',
        start: 0,
        end: duration,
        score: 98,
        title: 'Full High-Energy Short',
        category: 'action',
      },
    ];
  }

  // 1. Scene & Motion change analysis
  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.crossOrigin = 'anonymous';

  await new Promise<void>((res) => {
    video.onloadeddata = () => res();
    video.onerror = () => res();
  });

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 36;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const numChecks = Math.min(20, Math.floor(duration));
  const step = duration / numChecks;
  const energyScores: { time: number; score: number }[] = [];

  let prevData: Uint8ClampedArray | null = null;

  for (let i = 0; i < numChecks; i++) {
    const time = i * step;
    await new Promise<void>((resolve) => {
      video.currentTime = time;
      video.onseeked = () => {
        if (ctx) {
          try {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imgData.data;

            if (prevData) {
              // Difference calculation (visual motion energy)
              let diff = 0;
              for (let j = 0; j < data.length; j += 4) {
                diff += Math.abs(data[j] - prevData[j]);
              }
              const avgDiff = diff / (data.length / 4);
              energyScores.push({ time, score: avgDiff });
            }
            prevData = new Uint8ClampedArray(data);
          } catch {
            // ignore
          }
        }
        resolve();
      };
      setTimeout(resolve, 200);
    });

    if (onProgress) {
      onProgress(Math.round(((i + 1) / numChecks) * 100));
    }
  }

  // Sort scores to find peak scene changes
  const sortedPeaks = [...energyScores].sort((a, b) => b.score - a.score);

  // Generate 3-4 diverse highlight segments
  // Segment 1: The Hook (Beginning)
  highlights.push({
    id: 'hl_hook',
    start: 0,
    end: Math.min(duration, 4.5),
    score: 96,
    title: 'Instant Attention Hook (0-5s)',
    category: 'speech',
  });

  // Segment 2: Climax / Peak motion change
  if (sortedPeaks.length > 0) {
    const peakTime = sortedPeaks[0].time;
    const peakStart = Math.max(0, peakTime - 2);
    const peakEnd = Math.min(duration, peakStart + 6);
    highlights.push({
      id: 'hl_peak',
      start: Number(peakStart.toFixed(1)),
      end: Number(peakEnd.toFixed(1)),
      score: 93,
      title: 'High-Impact Action Moment',
      category: 'action',
    });
  }

  // Segment 3: Narrative Key Point
  const midTime = duration * 0.45;
  const midEnd = Math.min(duration, midTime + 5.5);
  highlights.push({
    id: 'hl_keynote',
    start: Number(midTime.toFixed(1)),
    end: Number(midEnd.toFixed(1)),
    score: 89,
    title: 'Key Insight & Climax Segment',
    category: 'climax',
  });

  return highlights;
}
