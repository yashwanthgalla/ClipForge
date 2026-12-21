import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useCaptionsStore } from '../../store/captionsStore';
import { useExportStore } from '../../store/exportStore';
import { useAudioTracksStore } from '../../store/audioTracksStore';
import { sanitizeFileName } from '../../utils/audioEngine';
import { renderClipToBlob } from './canvasRenderer';
import type { TextOverlay } from '../../types/video';
import type { BatchItem } from '../../types/export';

export type LayersAt = (partNumber: number) => TextOverlay[];

export async function executeExport(
  first: number,
  last: number,
  layersAt: LayersAt,
  baseFileName?: string
) {
  const { video, crop, keyframes, effects, aspectRatio } = useEditorStore.getState();
  const { segments, audioSettings } = useTimelineStore.getState();
  const { subtitles, style: captionStyle, enabled } = useCaptionsStore.getState();
  const { settings, progress, setProgress } = useExportStore.getState();
  const audioTracks = useAudioTracksStore.getState();

  if (!video || progress.isExporting || !segments[first - 1] || !segments[last - 1] || last < first) {
    return;
  }

  const count = last - first + 1;
  const files: BatchItem[] = [];
  const shouldCancel = () => useExportStore.getState().cancelRequested;
  const cleanBase = baseFileName?.trim() ? sanitizeFileName(baseFileName) : '';
  const customAudio =
    audioTracks.clips.length > 0
      ? {
          clips: audioTracks.clips,
          assets: audioTracks.assets,
          masterVolume: audioTracks.masterVolume,
          loop: audioTracks.loop,
          mixMode: audioTracks.mixMode,
        }
      : undefined;

  setProgress({ isExporting: true, statusText: 'Preparing clips…', progress: 0, error: undefined });

  try {
    for (let number = first; number <= last; number++) {
      if (shouldCancel()) throw new Error('Export cancelled.');
      const segment = segments[number - 1];
      const textOverlays = layersAt(number);
      for (const layer of textOverlays) {
        await document.fonts.load(layer.fontWeight + ' 32px ' + layer.fontFamily);
      }
      const statusText = segment.name + '  ·  ' + (number - first + 1) + ' of ' + count;
      setProgress({ statusText });

      const customFileName = cleanBase
        ? count === 1
          ? cleanBase
          : `${cleanBase}-clip-${String(number).padStart(2, '0')}`
        : undefined;

      const result = await renderClipToBlob({
        video,
        segment,
        baseCrop: segment.cropOverride || crop,
        keyframes,
        effects,
        subtitles,
        captionStyle,
        burnSubtitles: enabled && settings.burnSubtitles,
        textOverlays,
        audioSettings,
        customAudio,
        customFileName,
        exportSettings: { ...settings, aspectRatio },
        shouldCancel,
        onProgress: p => {
          const percent = Math.floor(((number - first) * 100 + p) / count);
          if (percent !== useExportStore.getState().progress.progress) {
            setProgress({ progress: percent });
          }
        },
      });
      files.push({ name: result.fileName, url: result.url });
      setProgress({ batchDownloads: [...files] });
      if (shouldCancel()) throw new Error('Export cancelled.');
      triggerDownload(result.url, result.fileName);
    }
    setProgress({ isExporting: false, progress: 100, statusText: 'Export complete' });
  } catch (error) {
    setProgress({
      isExporting: false,
      statusText: shouldCancel() ? 'Export cancelled' : 'Export interrupted',
      error: shouldCancel()
        ? 'Any finished clips are available below.'
        : error instanceof Error
        ? error.message
        : 'The browser could not export these clips.',
    });
  }
}

export function triggerDownload(url: string, fileName: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
