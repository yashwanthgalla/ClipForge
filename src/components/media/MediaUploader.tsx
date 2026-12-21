import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CircleHelp,
  Clapperboard,
  CloudUpload,
  Download,
  FileVideo,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Play,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { extractVideoMetadata } from '../../services/video/metadataService';
import { isYouTubeLink, loadWebVideo, localImporter } from '../../services/video/youtubeService';
import { splitVideo } from '../../utils/clips';
import { Brand, Dialog } from '../layout/Chrome';

const SAMPLES = [
  { label: 'Mountain peak', index: 0 },
  { label: 'Snowboard', index: 1 },
  { label: 'Sunset run', index: 2 },
];

export function MediaUploader() {
  const [mode, setMode] = useState<'file' | 'url'>('file');
  const [link, setLink] = useState('');
  const [quality, setQuality] = useState(1080);
  const [status, report] = useState('');
  const [error, setError] = useState('');
  const [help, setHelp] = useState(false);
  const [dragging, setDragging] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  const youtube = isYouTubeLink(link);
  const busy = Boolean(status);

  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (help || job.current || e.target instanceof HTMLInputElement) return;
      const text = e.clipboardData?.getData('text/plain').trim();
      if (text && /^https?:\/\//i.test(text)) {
        e.preventDefault();
        setLink(text);
        setMode('url');
        setError('');
        requestAnimationFrame(() => field.current?.focus());
      }
    }
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [help]);

  async function open(source: File | 'web' | 'demo', part = 0) {
    if (job.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    job.current = controller;
    setError('');
    report('Opening video…');
    try {
      let media: File;
      if (source === 'web') {
        media = (await loadWebVideo(link, report, signal, quality)).file;
      } else if (source === 'demo') {
        const res = await fetch('/alpine-session.mp4', { signal });
        if (!res.ok) throw new Error('Could not open the demo. Try a local video.');
        media = new File([await res.blob()], 'Alpine Session.mp4', { type: 'video/mp4' });
      } else {
        media = source;
      }
      report('Reading video frames…');
      const meta = await extractVideoMetadata(media, media.name, {
        signal,
        maxDuration: source === 'web' ? 10800 : undefined,
      });
      const clips = splitVideo(meta.duration);
      const timeline = useTimelineStore.getState();
      timeline.resetTimeline(meta.duration);
      timeline.setSegments(clips);
      timeline.setActiveSegmentId((clips[part] || clips[0]).id);
      useEditorStore.getState().setVideo(meta);
    } catch (err) {
      if (!signal.aborted) {
        setError(err instanceof Error ? err.message : 'Could not open this video.');
      }
    } finally {
      job.current = null;
      report('');
    }
  }

  function switchMode(tab: 'file' | 'url') {
    setMode(tab);
    setError('');
    if (tab === 'url') requestAnimationFrame(() => field.current?.focus());
  }

  return (
    <div className="home">
      <header className="home-head">
        <Brand />
        <nav>
          <button className="plain" onClick={() => setHelp(true)} aria-label="How it works">
            <CircleHelp />
            <span>How it works</span>
          </button>
          <button className="secondary" disabled={busy} onClick={() => open('demo', 1)}>
            <Play fill="currentColor" />
            Try demo
          </button>
        </nav>
      </header>

      <main className="intake-shell">
        <section className="intake-hero">
          <div className="eyebrow">
            <Sparkles />
            Auto 30s batch clipper · Runs locally
          </div>
          <h1>
            Turn long videos into <span>ready-to-post shorts.</span>
          </h1>
          <p className="subhead">
            Drop a video or paste a link. ClipForge slices it into 30-second parts, styles every clip at once, and exports them in one batch.
          </p>
        </section>

        <div className="import-panel" aria-busy={busy}>
          <div className="import-tabs" role="group" aria-label="Video source">
            <button disabled={busy} aria-pressed={mode === 'file'} onClick={() => switchMode('file')}>
              <Upload />
              Upload file
            </button>
            <button disabled={busy} aria-pressed={mode === 'url'} onClick={() => switchMode('url')}>
              <Link2 />
              Paste link
            </button>
          </div>

          <input
            hidden
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*,.mov"
            ref={file}
            onChange={e => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) open(f);
            }}
          />

          {busy ? (
            <div className="loading-source">
              <LoaderCircle className="spinning" />
              <span role="status">{status}</span>
              <button className="secondary" onClick={() => job.current?.abort()}>
                <X />
                Cancel
              </button>
            </div>
          ) : mode === 'file' ? (
            <button
              className={'drop' + (dragging ? ' over' : '')}
              onClick={() => file.current?.click()}
              onDragOver={e => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files[0];
                if (f) open(f);
              }}
            >
              <div className="drop-badge">
                <CloudUpload />
              </div>
              <strong>{dragging ? 'Release to import video' : 'Drop your video here'}</strong>
              <small>MP4, MOV, or WebM · Smoothly handles up to 3-hour videos</small>
              <span className="primary">
                Choose video file <ArrowRight />
              </span>
            </button>
          ) : (
            <form
              className="link-form"
              onSubmit={e => {
                e.preventDefault();
                if (link.trim()) open('web');
              }}
            >
              <label htmlFor="link">Video or YouTube URL</label>
              <div className="link-input-wrap">
                <Link2 />
                <input
                  id="link"
                  ref={field}
                  type="url"
                  required
                  autoComplete="off"
                  value={link}
                  placeholder={localImporter ? 'https://youtu.be/... or direct .mp4 URL' : 'https://example.com/video.mp4'}
                  onChange={e => {
                    setError('');
                    setLink(e.target.value);
                  }}
                />
              </div>
              <small>
                {youtube && !localImporter
                  ? 'Run ClipForge locally to import public YouTube links.'
                  : 'Authorized public links only · Up to 3 hours and 6 GiB.'}
              </small>
              <div className="actions">
                {youtube && localImporter && (
                  <select
                    aria-label="Maximum quality"
                    value={quality}
                    onChange={e => setQuality(Number(e.target.value))}
                  >
                    {[1080, 720, 360].map(q => (
                      <option key={q} value={q}>
                        Up to {q}p
                      </option>
                    ))}
                  </select>
                )}
                <button className="primary" disabled={!link.trim() || (youtube && !localImporter)}>
                  Import &amp; slice into 30s <ArrowRight />
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="notice" role="alert">
              <AlertCircle />
              <div>
                {error}
                {mode === 'url' && (
                  <p>
                    {youtube && (
                      <>
                        For your own uploads, download from{' '}
                        <a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer">
                          YouTube Studio
                        </a>
                        .{' '}
                      </>
                    )}
                    <button onClick={() => switchMode('file')}>Upload a file instead</button>
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="sample-bar">
          <span className="sample-label">Try sample video:</span>
          <div className="sample-clips">
            {SAMPLES.map(sample => (
              <button
                key={sample.label}
                className="sample-chip"
                disabled={busy}
                onClick={() => open('demo', sample.index)}
              >
                <span className={'sample-thumb shot-' + sample.index} />
                <span>{sample.label}</span>
              </button>
            ))}
          </div>
          <button className="plain" disabled={busy} onClick={() => open('demo', 0)}>
            Open all <ArrowRight />
          </button>
        </div>

        <div className="steps-row" aria-label="Workflow">
          <div className="step-card">
            <div className="step-icon"><Scissors /></div>
            <div>
              <strong>1. Auto 30s cuts</strong>
              <span>Instantly splits the full video into clean 30-second parts.</span>
            </div>
          </div>
          <div className="step-card">
            <div className="step-icon"><SlidersHorizontal /></div>
            <div>
              <strong>2. Style &amp; rotate</strong>
              <span>Pick ratio, blur fill, rotation, flips, filters, and draggable text.</span>
            </div>
          </div>
          <div className="step-card">
            <div className="step-icon"><Download /></div>
            <div>
              <strong>3. Batch export</strong>
              <span>Export one clip, a range, or every part directly in your browser.</span>
            </div>
          </div>
        </div>
      </main>

      <footer className="home-foot">
        <span><LockKeyhole /> Stays on your device</span>
        <span><Check /> No sign-up or cloud uploads</span>
        <span><Check /> Supports up to 3-hour videos</span>
      </footer>

      {help && (
        <Dialog title="How ClipForge works" dismiss={() => setHelp(false)}>
          <ol className="instructions">
            <li>
              <FileVideo />
              <div>
                <strong>Import a video</strong>
                <p>Drop a local MP4/MOV/WebM file or paste a direct video link. Public YouTube links work when running locally.</p>
              </div>
            </li>
            <li>
              <Scissors />
              <div>
                <strong>Automatic 30-second slicing</strong>
                <p>The entire video is cut into 30-second parts. Any trailing piece shorter than 1.5 seconds merges into the previous clip.</p>
              </div>
            </li>
            <li>
              <SlidersHorizontal />
              <div>
                <strong>Style everything once</strong>
                <p>Choose aspect ratio, framing, rotation/flip, color filter, and a draggable headline. Changes apply to the whole batch.</p>
              </div>
            </li>
            <li>
              <Download />
              <div>
                <strong>Batch export in browser</strong>
                <p>Export a single clip, a custom range, or every part. Keep the tab open while exporting.</p>
              </div>
            </li>
          </ol>
          <button
            className="primary full"
            disabled={busy}
            onClick={() => {
              setHelp(false);
              open('demo', 1);
            }}
          >
            <Clapperboard />
            Open demo in studio
          </button>
        </Dialog>
      )}
    </div>
  );
}
