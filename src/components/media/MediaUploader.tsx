import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, ArrowRight, Check, CircleHelp, Clapperboard, CloudUpload, Download,
  FileVideo, Link2, LoaderCircle, LockKeyhole, Play, Scissors, SlidersHorizontal, Upload, X,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { extractVideoMetadata } from '../../services/video/metadataService';
import { isYouTubeLink, loadWebVideo, localImporter } from '../../services/video/youtubeService';
import { splitVideo } from '../../utils/clips';
import { Brand, Dialog } from '../layout/Chrome';

function Showcase({ start, disabled }: { start: (part: number) => void; disabled: boolean }) {
  const [focus, setFocus] = useState(1);
  return (
    <div className="showcase" aria-label="Alpine demo clips">
      <div className="reel" onMouseLeave={() => setFocus(1)}>
        {['Mountain peak', 'Snowboard', 'Sunset'].map((name, index) => (
          <button key={name} disabled={disabled} aria-label={'Open demo clip ' + (index + 1) + ' – ' + name}
            className={'poster shot-' + index} onMouseEnter={() => setFocus(index)}
            onFocus={() => setFocus(index)} onBlur={() => setFocus(1)} onClick={() => start(index)}>
            <span className="poster-index">CLIP 0{index + 1}</span>
            <span className="poster-bottom"><Play fill="currentColor" />00:30</span>
          </button>
        ))}
      </div>
      <div className="ruler" aria-hidden="true">
        <div className="ticks">{['00:00', '00:30', '01:00', '01:30'].map(t => <span key={t}>{t}</span>)}</div>
        <div className="strip">
          {[0, 1, 2].map(i => <div key={i} className={focus === i ? 'marked' : ''}>
            {[0, 1, 2, 3].map(n => <span key={n} className={'shot-' + i} />)}
          </div>)}
          <i /><i />
        </div>
      </div>
    </div>
  );
}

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
        setLink(text); setMode('url'); setError('');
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
      const meta = await extractVideoMetadata(media, media.name, { signal, maxDuration: source === 'web' ? 10800 : undefined });
      const clips = splitVideo(meta.duration);
      const timeline = useTimelineStore.getState();
      timeline.resetTimeline(meta.duration);
      timeline.setSegments(clips);
      timeline.setActiveSegmentId((clips[part] || clips[0]).id);
      useEditorStore.getState().setVideo(meta);
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : 'Could not open this video.');
    } finally {
      job.current = null;
      report('');
    }
  }

  function switchMode(tab: 'file' | 'url') {
    setMode(tab); setError('');
    if (tab === 'url') requestAnimationFrame(() => field.current?.focus());
  }
  return (
    <div className="home">
      <header className="home-head">
        <Brand />
        <nav>
          <button className="plain" onClick={() => setHelp(true)} aria-label="How it works">
            <CircleHelp /><span>How it works</span>
          </button>
          <button className="secondary" disabled={busy} onClick={() => open('demo', 1)}><Play fill="currentColor" />Try demo</button>
        </nav>
      </header>
      <main className="intro">
        <section className="intake">
          <h1>One video.<br /><em>Many shorts.</em></h1>
          <p className="subhead">Split a long video into 30-second clips. Style them all at once and export in a single batch.</p>
          <div className="import-panel" aria-busy={busy}>
            <div className="import-tabs" role="group" aria-label="Video source">
              <button disabled={busy} aria-pressed={mode === 'file'} onClick={() => switchMode('file')}><Upload />Upload file</button>
              <button disabled={busy} aria-pressed={mode === 'url'} onClick={() => switchMode('url')}><Link2 />Paste link</button>
            </div>
            <input hidden type="file" accept="video/mp4,video/webm,video/quicktime,video/*,.mov" ref={file}
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) open(f); }} />
            {busy ? (
              <div className="loading-source">
                <LoaderCircle className="spinning" /><span role="status">{status}</span>
                <button className="secondary" onClick={() => job.current?.abort()}><X />Cancel</button>
              </div>
            ) : mode === 'file' ? (
              <button className={'drop' + (dragging ? ' over' : '')}
                onClick={() => file.current?.click()}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => {
                  e.preventDefault(); setDragging(false);
                  const f = e.dataTransfer.files[0]; if (f) open(f);
                }}>
                <CloudUpload />
                <strong>{dragging ? 'Release to import' : 'Drop your video here'}</strong>
                <small>MP4, MOV or WebM · Up to 3 hours</small>
                <span className="primary">Choose file <ArrowRight /></span>
              </button>
            ) : (
              <form className="link-form" onSubmit={e => { e.preventDefault(); if (link.trim()) open('web'); }}>
                <label htmlFor="link">Video URL</label>
                <input id="link" ref={field} type="url" required autoComplete="off" value={link}
                  placeholder={localImporter ? 'YouTube or direct video link' : 'https://example.com/video.mp4'}
                  onChange={e => { setError(''); setLink(e.target.value); }} />
                <small>{youtube && !localImporter ? 'Open ClipForge locally for YouTube imports.' :
                  'Use a video you can download. Up to 3 hours and 6 GiB.'}</small>
                <div className="actions">
                  {youtube && localImporter && <select aria-label="Maximum quality" value={quality} onChange={e => setQuality(Number(e.target.value))}>
                    {[1080, 720, 360].map(q => <option key={q} value={q}>Up to {q}p</option>)}
                  </select>}
                  <button className="primary" disabled={!link.trim() || (youtube && !localImporter)}>Import & cut <ArrowRight /></button>
                </div>
              </form>
            )}
            {error && <div className="notice" role="alert"><AlertCircle /><div>{error}
              {mode === 'url' && <p>
                {youtube && <>For your own uploads, try <a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer">YouTube Studio</a>. </>}
                <button onClick={() => switchMode('file')}>Upload a file</button>
              </p>}</div></div>}
          </div>
        </section>
        <Showcase disabled={busy} start={i => open('demo', i)} />
      </main>
      <footer className="home-foot">
        <span><LockKeyhole />Your edits stay on this device</span>
        <span><Check />No sign-up</span>
      </footer>
      {help && <Dialog title="How it works" dismiss={() => setHelp(false)}>
        <ol className="instructions">
          <li><FileVideo /><div><strong>Choose a video</strong><p>Drop in a file or paste a direct video link. The local app also supports authorized YouTube imports.</p></div></li>
          <li><Scissors /><div><strong>Review the cuts</strong><p>ClipForge splits every 30 seconds. A final piece shorter than 1.5 seconds joins the last clip.</p></div></li>
          <li><SlidersHorizontal /><div><strong>Style the batch</strong><p>Choose a ratio, frame and filter. Add a headline and drag it into place. Changes apply to all clips.</p></div></li>
          <li><Download /><div><strong>Export your clips</strong><p>Save the current clip, a range or the entire set. Keep this tab open during export. Refreshing clears the session.</p></div></li>
        </ol>
        <button className="primary full" disabled={busy} onClick={() => { setHelp(false); open('demo', 1); }}><Clapperboard />Open demo in studio</button>
      </Dialog>}
    </div>
  );
}
