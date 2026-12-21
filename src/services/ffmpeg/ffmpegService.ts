import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useCaptionsStore } from '../../store/captionsStore';
import { useExportStore } from '../../store/exportStore';
import { renderClipToBlob } from './canvasRenderer';
import { BatchItem } from '../../types/export';

export async function executeExport(): Promise<void> {
  const {
    video,
    crop,
    keyframes,
    effects,
    textOverlays,
  } = useEditorStore.getState();

  const { segments, activeSegmentId, audioSettings } = useTimelineStore.getState();
  const { subtitles, style: captionStyle, enabled: captionsEnabled } = useCaptionsStore.getState();
  const { settings, setProgress, cancelRequested } = useExportStore.getState();

  if (!video) throw new Error('No video loaded to export.');

  const activeSegment = segments.find((s) => s.id === activeSegmentId) || segments[0];

  setProgress({
    isExporting: true,
    progress: 0,
    statusText: 'Preparing export pipeline...',
    error: undefined,
    downloadUrl: undefined,
    batchDownloads: undefined,
  });

  try {
    if (settings.exportMode === 'all_clips_separate' && segments.length > 1) {
      const batchList: BatchItem[] = [];

      for (let i = 0; i < segments.length; i++) {
        if (useExportStore.getState().cancelRequested) {
          throw new Error('Batch export cancelled.');
        }

        const seg = segments[i];
        const result = await renderClipToBlob({
          video,
          segment: seg,
          baseCrop: seg.cropOverride || crop,
          keyframes,
          effects,
          subtitles,
          captionStyle,
          burnSubtitles: captionsEnabled && settings.burnSubtitles,
          textOverlays,
          audioSettings,
          exportSettings: settings,
          onProgress: (p, status) => {
            const overall = ((i + p / 100) / segments.length) * 100;
            setProgress({
              progress: overall,
              statusText: `[Short ${i + 1}/${segments.length}: ${seg.name}] ${status}`,
            });
          },
          shouldCancel: () => useExportStore.getState().cancelRequested,
        });

        batchList.push({ name: result.fileName, url: result.url });

        // Trigger immediate individual download
        triggerDownload(result.url, result.fileName);

        // Small delay between batch downloads
        await new Promise((r) => setTimeout(r, 400));
      }

      setProgress({
        isExporting: false,
        progress: 100,
        statusText: `All ${segments.length} shorts rendered & downloaded!`,
        batchDownloads: batchList,
      });
    } else {
      // Export active clip
      const result = await renderClipToBlob({
        video,
        segment: activeSegment,
        baseCrop: activeSegment.cropOverride || crop,
        keyframes,
        effects,
        subtitles,
        captionStyle,
        burnSubtitles: captionsEnabled && settings.burnSubtitles,
        textOverlays,
        audioSettings,
        exportSettings: settings,
        onProgress: (progress, statusText) => {
          setProgress({ progress, statusText });
        },
        shouldCancel: () => useExportStore.getState().cancelRequested,
      });

      setProgress({
        isExporting: false,
        progress: 100,
        statusText: 'Rendering complete!',
        downloadUrl: result.url,
        downloadFileName: result.fileName,
      });

      // Immediate download
      triggerDownload(result.url, result.fileName);
    }
  } catch (err: unknown) {
    const errorMsg = (err as Error)?.message || 'Export failed.';
    setProgress({
      isExporting: false,
      error: errorMsg,
      statusText: errorMsg,
    });
  }
}

export function triggerDownload(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
