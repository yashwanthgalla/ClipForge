import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileEdit, LoaderCircle, Music, Share2, Volume2, VolumeX } from 'lucide-react';
import { useExportStore } from '../../store/exportStore';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useAudioTracksStore } from '../../store/audioTracksStore';
import { Dialog } from '../layout/Chrome';
import { executeExport, type LayersAt } from '../../services/ffmpeg/ffmpegService';
import { outputSize, recorderFormat } from '../../services/ffmpeg/canvasRenderer';
import { revokeManagedObjectURL } from '../../utils/memoryUtils';
import { sanitizeFileName } from '../../utils/audioEngine';
import type { ExportFps, ExportQuality, ExportResolution } from '../../types/export';

export function ExportModal({
  layersAt,
  onPublish,
}: {
  layersAt: LayersAt;
  onPublish?: (files: { name: string; url: string }[]) => void;
}) {
  const {
    closeExportModal,
    settings,
    setSettings,
    progress,
    requestCancel,
    cancelRequested,
    resetProgress,
  } = useExportStore();
  const { aspectRatio, video } = useEditorStore();
  const { segments, activeSegmentId, audioSettings } = useTimelineStore();
  const audioClipCount = useAudioTracksStore(s => s.clips.length);

  const current = Math.max(1, segments.findIndex(s => s.id === activeSegmentId) + 1);
  const total = segments.length;

  const defaultBase = sanitizeFileName(
    (video?.name || 'clipforge-video').replace(/\.[^/.]+$/, ''),
    'clipforge-video'
  );

  const [fileName, setFileName] = useState(defaultBase);
  const [scope, setScope] = useState<'current' | 'all' | 'ten' | 'range'>('current');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState(String(total));

  const first = scope === 'current' ? current : scope === 'range' ? Number(from) : 1;
  const last =
    scope === 'current'
      ? current
      : scope === 'range'
      ? Number(to)
      : scope === 'ten'
      ? Math.min(10, total)
      : total;

  const valid =
    Number.isInteger(first) &&
    Number.isInteger(last) &&
    first >= 1 &&
    last <= total &&
    first <= last;
  const count = last - first + 1;
  const format = recorderFormat().split(';')[0].slice(6).toUpperCase();
  const ext = format.toLowerCase() === 'mp4' ? 'mp4' : 'webm';
  const { width, height } = outputSize({ ...settings, aspectRatio });
  const busy = progress.isExporting;
  const finished = Boolean(progress.error) || progress.progress === 100;
  const files = progress.batchDownloads ?? [];

  const cleanName = sanitizeFileName(fileName, defaultBase);
  const previewName =
    count === 1
      ? `${cleanName}.${ext}`
      : `${cleanName}-clip-${String(first).padStart(2, '0')}.${ext} … ${cleanName}-clip-${String(last).padStart(2, '0')}.${ext}`;

  function clear() {
    files.forEach(item => revokeManagedObjectURL(item.url));
    resetProgress();
  }

  function close() {
    if (!busy) {
      clear();
      closeExportModal();
    }
  }

  const scopeOptions: { id: 'current' | 'all' | 'ten' | 'range'; label: string; hint: string }[] = [
    { id: 'current', label: `Current clip`, hint: `Clip ${current} only` },
    { id: 'all', label: 'All clips', hint: `${total} files` },
    ...(total >= 10
      ? [{ id: 'ten' as const, label: 'First 10 clips', hint: 'Quick batch' }]
      : []),
    ...(total > 1
      ? [{ id: 'range' as const, label: 'Custom range', hint: 'Pick start & end' }]
      : []),
  ];

  const audioSummary =
    audioClipCount > 0
      ? `${audioClipCount} edited ${audioClipCount === 1 ? 'song' : 'songs'}${audioSettings.isMuted ? ' (video muted)' : ' + video audio'}`
      : audioSettings.isMuted
      ? 'Muted'
      : `Original audio (${audioSettings.videoVolume}%)`;

  return (
    <Dialog
      title={busy ? 'Exporting clips…' : finished ? progress.statusText : 'Name & export'}
      dismiss={close}
      busy={busy}
    >
      {busy ? (
        <div className="export-live">
          <div className="inline-row">
            <span>{progress.statusText}</span>
            <strong>{Math.round(progress.progress)}%</strong>
          </div>
          <progress max={100} value={progress.progress} aria-label="Export progress" />
          <p className="modal-note">
            Keep this tab open. Each clip downloads automatically—allow multiple downloads if your browser prompts.
          </p>
          <button className="secondary full" disabled={cancelRequested} onClick={requestCancel}>
            {cancelRequested ? (
              <>
                <LoaderCircle className="spinning" />
                Cancelling…
              </>
            ) : (
              'Cancel export'
            )}
          </button>
        </div>
      ) : finished ? (
        <>
          <div className="receipt">
            {progress.error ? (
              <AlertCircle style={{ color: 'var(--danger)' }} />
            ) : (
              <CheckCircle2 />
            )}
            <p>
              {progress.error ||
                'Your files are ready. If any download was blocked by the browser, grab it below before closing.'}
            </p>
          </div>
          {files.length > 0 && (
            <div className="files">
              {files.map(file => (
                <a key={file.url} href={file.url} download={file.name}>
                  <span>{file.name}</span>
                  <Download />
                </a>
              ))}
            </div>
          )}
          <div className="actions end">
            {progress.error && (
              <button className="secondary" onClick={clear}>
                Back to settings
              </button>
            )}
            {files.length > 0 && onPublish && (
              <button
                className="secondary"
                onClick={() => {
                  const snapshot = [...files];
                  closeExportModal();
                  onPublish(snapshot);
                }}
              >
                <Share2 />
                Post to YT / IG
              </button>
            )}
            <button className="primary" onClick={close}>
              Back to studio
            </button>
          </div>
        </>
      ) : (
        <form
          className="export-form"
          onSubmit={e => {
            e.preventDefault();
            if (valid && format) void executeExport(first, last, layersAt, fileName);
          }}
        >
          {/* Prominent filename prompt before exporting */}
          <label>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FileEdit style={{ width: 14, height: 14, color: 'var(--accent-bright)' }} />
              File name before saving
            </span>
            <input
              type="text"
              value={fileName}
              onChange={e => setFileName(e.target.value)}
              placeholder="e.g. my-viral-short"
              autoFocus
            />
            <small className="save-preview" title={previewName}>
              Saves as: {previewName}
            </small>
          </label>

          <div style={{ display: 'grid', gap: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 560, color: 'var(--soft)' }}>
              Download current clip or batch?
            </span>
            <div className="scope-grid" role="group" aria-label="Export scope">
              {scopeOptions.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  className="scope-card"
                  aria-pressed={scope === opt.id}
                  onClick={() => setScope(opt.id)}
                >
                  <strong>{opt.label}</strong>
                  <small>{opt.hint}</small>
                </button>
              ))}
            </div>
          </div>

          {scope === 'range' && (
            <div className="field-pair">
              <label>
                From clip
                <input
                  type="number"
                  min={1}
                  max={total}
                  value={from}
                  onChange={e => setFrom(e.target.value)}
                  required
                />
              </label>
              <label>
                To clip
                <input
                  type="number"
                  min={1}
                  max={total}
                  value={to}
                  onChange={e => setTo(e.target.value)}
                  required
                />
              </label>
            </div>
          )}

          {!valid && <p role="alert">Choose clips 1 to {total} in ascending order.</p>}

          <div className="field-pair">
            <label>
              Resolution
              <select
                value={settings.resolution}
                onChange={e => setSettings({ resolution: e.target.value as ExportResolution })}
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K Ultra HD</option>
              </select>
            </label>
            <label>
              Frame rate
              <select
                value={settings.fps}
                onChange={e => setSettings({ fps: Number(e.target.value) as ExportFps })}
              >
                {[24, 30, 60].map(fps => (
                  <option value={fps} key={fps}>
                    {fps} fps
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Quality
            <select
              value={settings.quality}
              onChange={e => setSettings({ quality: e.target.value as ExportQuality })}
            >
              <option value="high">High · 10 Mbps</option>
              <option value="medium">Balanced · 5 Mbps</option>
              <option value="low">Compact · 2.5 Mbps</option>
            </select>
          </label>

          <div className="export-spec" style={{ display: 'grid', gap: 4 }}>
            <span>
              {format ? (
                <>
                  {format} · {width}×{height} · {aspectRatio} · {settings.fps} fps
                </>
              ) : (
                'Recording unavailable in this browser.'
              )}
            </span>
            <span style={{ fontSize: 11, opacity: 0.85, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              {audioClipCount > 0 ? <Music style={{ width: 12, height: 12 }} /> : audioSettings.isMuted ? <VolumeX style={{ width: 12, height: 12 }} /> : <Volume2 style={{ width: 12, height: 12 }} />}
              {audioSummary}
            </span>
          </div>

          <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
            <button type="submit" className="primary full" disabled={!valid || !format}>
              <Download />
              <span className="btn-label">
                {valid
                  ? scope === 'current'
                    ? `Download Clip ${current}`
                    : `Export ${count} ${count === 1 ? 'clip' : 'clips'}`
                  : 'Export clips'}
              </span>
            </button>
            {scope !== 'current' && format && (
              <button
                type="button"
                className="secondary full"
                onClick={() => void executeExport(current, current, layersAt, fileName)}
              >
                <Download />
                <span className="btn-label">Just download current clip ({current})</span>
              </button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  );
}
