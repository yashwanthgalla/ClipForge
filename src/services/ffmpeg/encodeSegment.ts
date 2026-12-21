import {
  Input, MP4, WEBM, QTFF, MATROSKA, BlobSource, Output, BufferTarget, Mp4OutputFormat,
  WebMOutputFormat, Conversion, Quality, type VideoSample,
} from 'mediabunny';
import type { RenderOptions } from './canvasRenderer';

// Use source timestamps so encoding on a busy computer cannot stretch a clip.
// Load the muxer only on export, and decode only the current segment.
export async function encodeSegment(
  file: File, options: RenderOptions, mimeType: string, bitrate: number,
  canvas: HTMLCanvasElement, paint: (frame: VideoSample, time: number) => void,
): Promise<Blob | null> {
  const { segment, exportSettings, shouldCancel, onProgress, audioSettings } = options;
  const mp4 = mimeType.startsWith('video/mp4');
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] });
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  let timer: ReturnType<typeof setInterval> | undefined;
  try {
    const job = await Conversion.init({
      input, output, tracks: 'primary', showWarnings: false, tags: {},
      trim: { start: segment.start, end: segment.end },
      audio: audioSettings.isMuted ? { discard: true } : { codec: mp4 ? 'aac' : 'opus' },
      video: {
        codec: mp4 ? 'avc' : 'vp9', frameRate: exportSettings.fps, quality: new Quality({ bitrate }),
        processedWidth: canvas.width, processedHeight: canvas.height,
        allowTransformationMetadata: false,
        process(sample) {
          paint(sample, segment.start + sample.timestamp);
          return canvas;
        },
      },
    });
    // Some browsers can play a file but lack its standalone decoder/encoder.
    // Fall back as a unit instead of accidentally exporting silent audio or video only.
    if (!job.isValid || !job.utilizedTracks.some(track => track.isVideoTrack()) ||
        (!audioSettings.isMuted && await input.getPrimaryAudioTrack() && !job.utilizedTracks.some(track => track.isAudioTrack()))) {
      return null;
    }
    if (shouldCancel()) throw new Error('Export cancelled.');
    job.onProgress = fraction => onProgress(Math.min(99, fraction * 100), segment.name);
    timer = setInterval(() => {
      if (shouldCancel()) void job.cancel();
    }, 100);
    await job.execute();
    if (!output.target.buffer?.byteLength) throw new Error('No frames recorded. Try a lower resolution.');
    return new Blob([output.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' });
  } finally {
    clearInterval(timer);
    input.dispose();
  }
}
