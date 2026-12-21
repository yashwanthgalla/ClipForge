import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, LoaderCircle } from 'lucide-react';
import { useExportStore } from '../../store/exportStore';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { Dialog } from '../layout/Chrome';
import { executeExport, type LayersAt } from '../../services/ffmpeg/ffmpegService';
import { outputSize, recorderFormat } from '../../services/ffmpeg/canvasRenderer';
import { revokeManagedObjectURL } from '../../utils/memoryUtils';
import type { ExportFps, ExportQuality, ExportResolution } from '../../types/export';

export function ExportModal({ layersAt }: { layersAt: LayersAt }) {
  const { closeExportModal, settings, setSettings, progress, requestCancel, cancelRequested, resetProgress } = useExportStore();
  const aspectRatio = useEditorStore(s => s.aspectRatio);
  const { segments, activeSegmentId } = useTimelineStore();
  const current = segments.findIndex(s => s.id === activeSegmentId) + 1;
  const total = segments.length;
  const [scope, setScope] = useState('all');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState(String(total));
  const first = scope === 'current' ? current : scope === 'range' ? Number(from) : 1;
  const last = scope === 'current' ? current : scope === 'range' ? Number(to) : scope === 'ten' ? Math.min(10, total) : total;
  const valid = Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last <= total && first <= last;
  const count = last - first + 1;
  const format = recorderFormat().split(';')[0].slice(6).toUpperCase();
  const { width, height } = outputSize({ ...settings, aspectRatio });
  const busy = progress.isExporting;
  const finished = Boolean(progress.error) || progress.progress === 100;
  const files = progress.batchDownloads ?? [];

  function clear() {
    files.forEach(item => revokeManagedObjectURL(item.url));
    resetProgress();
  }
  function close() { if (!busy) { clear(); closeExportModal(); } }

  return (
    <Dialog title={busy ? 'Exporting clips' : finished ? progress.statusText : 'Export clips'} dismiss={close} busy={busy}>
      {busy ? <div className="export-live">
        <div className="inline-row"><span>{progress.statusText}</span><strong>{progress.progress}%</strong></div>
        <progress max={100} value={progress.progress} aria-label="Export progress" />
        <p className="modal-note">Keep this tab open. Each clip downloads separately. Allow multiple downloads if your browser asks.</p>
        <button className="secondary full" disabled={cancelRequested} onClick={requestCancel}>
          {cancelRequested ? <><LoaderCircle className="spinning" />Cancelling…</> : 'Cancel export'}
        </button>
      </div> : finished ? <>
        <div className="receipt">
          {progress.error ? <AlertCircle /> : <CheckCircle2 />}
          <p>{progress.error || 'Your files are ready. If a download was blocked, save it below before closing this window.'}</p>
        </div>
        {files.length > 0 && <div className="files">{files.map(file =>
          <a key={file.url} href={file.url} download={file.name}><span>{file.name}</span><Download /></a>)}</div>}
        <div className="actions end">
          {progress.error && <button className="secondary" onClick={clear}>Export settings</button>}
          <button className="primary" onClick={close}>Back to studio</button>
        </div>
      </> : <form className="export-form" onSubmit={e => {
        e.preventDefault();
        if (valid && format) void executeExport(first, last, layersAt);
      }}>
        <label>Clips to export
          <select value={scope} onChange={e => setScope(e.target.value)}>
            <option value="all">All clips ({total})</option>
            <option value="current">Current clip ({current})</option>
            {total >= 10 && <option value="ten">First 10 clips</option>}
            <option value="range">Custom range</option>
          </select>
        </label>
        {scope === 'range' && <div className="field-pair">
          <label>From clip<input type="number" min={1} max={total} value={from} onChange={e => setFrom(e.target.value)} required /></label>
          <label>To clip<input type="number" min={1} max={total} value={to} onChange={e => setTo(e.target.value)} required /></label>
        </div>}
        {!valid && <p role="alert">Choose clips 1 to {total} in ascending order.</p>}
        <div className="field-pair">
          <label>Resolution<select value={settings.resolution} onChange={e => setSettings({ resolution: e.target.value as ExportResolution })}>
            <option value="720p">720p</option><option value="1080p">1080p</option><option value="4k">4K</option>
          </select></label>
          <label>Target frame rate<select value={settings.fps} onChange={e => setSettings({ fps: Number(e.target.value) as ExportFps })}>
            {[24,30,60].map(fps => <option value={fps} key={fps}>{fps} fps</option>)}
          </select></label>
        </div>
        <label>Quality<select value={settings.quality} onChange={e => setSettings({ quality: e.target.value as ExportQuality })}>
          <option value="high">High · 10 Mbps</option><option value="medium">Balanced · 5 Mbps</option><option value="low">Compact · 2.5 Mbps</option>
        </select></label>
        <div className="export-spec">{format ? <>{format} · {width} × {height} · {aspectRatio}</> : 'Recording unavailable in this browser.'}</div>
        <button className="primary full" disabled={!valid || !format}><Download />
          {valid ? 'Export ' + count + (count === 1 ? ' clip' : ' clips') : 'Export clips'}
        </button>
      </form>}
    </Dialog>
  );
}
