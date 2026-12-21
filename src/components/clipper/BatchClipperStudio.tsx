import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpFromLine, ChevronLeft, ChevronRight, Download, Film, Grid3X3,
  Maximize, Minimize, Pause, Play, Replace, SkipBack, SkipForward, Volume2, VolumeX,
} from 'lucide-react';
import { Brand, Dialog } from '../layout/Chrome';
import { PortraitPreview } from '../editor/PortraitPreview';
import { ExportModal } from '../export/ExportModal';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useExportStore } from '../../store/exportStore';
import { loadClipFrames } from '../../services/video/thumbnailService';
import { formatTimeLong as clock } from '../../utils/timeUtils';
import { partLabel, defaultTitle, type Title } from '../../utils/clips';
import type { VideoMetadata } from '../../types/video';
import { StylePanel } from './StylePanel';

const pageSize = 12;

function seek(player: HTMLVideoElement | null, seconds: number) {
  if (player && player.readyState >= 1) player.currentTime = seconds;
}

export function BatchClipperStudio({ video }: { video: VideoMetadata }) {
  const { segments, activeSegmentId, setActiveSegmentId } = useTimelineStore();
  const { aspectRatio, resetEditor } = useEditorStore();
  const { isOpen, openExportModal, resetProgress } = useExportStore();
  const index = Math.max(0, segments.findIndex(s => s.id === activeSegmentId));
  const clip = segments[index];
  const length = clip.end - clip.start;
  const [title, setTitle] = useState<Title>(defaultTitle);
  const changeTitle = (patch: Partial<Title>) => setTitle(old => ({ ...old, ...patch }));
  const [replace, setReplace] = useState(false);
  const [focus, setFocus] = useState(false);
  const [guides, setGuides] = useState(false);
  const [player, setPlayer] = useState<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!focus) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; };
  }, [focus]);
  const [elapsed, setElapsed] = useState(0);
  const [problem, setProblem] = useState('');
  const [frames, setFrames] = useState<Record<string, string>>({});
  const activeCard = useRef<HTMLButtonElement>(null);
  const page = Math.floor(index / pageSize);
  const pages = Math.ceil(segments.length / pageSize);
  const visible = useMemo(() => segments.slice(page * pageSize, (page + 1) * pageSize), [segments, page]);
  const layersAt = useCallback((number: number) => {
    const text = partLabel(title.text, title.number, number);
    return title.enabled && text ? [{ ...title, text }] : [];
  }, [title]);
  const layers = useMemo(() => layersAt(index + 1), [layersAt, index]);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => loadClipFrames(video.url, visible, (id, img) =>
    setFrames(old => ({ ...old, [id]: img }))), [video.url, visible]);

  useEffect(() => {
    const card = activeCard.current;
    const row = card?.parentElement;
    if (!card || !row) return;
    row.scrollLeft = card.offsetLeft - (row.clientWidth - card.offsetWidth) / 2;
  }, [index, focus]);

  useEffect(() => {
    if (!player) return;
    function start() {
      seek(player, clip.start);
    }
    if (player.readyState >= 1) start();
    else player.addEventListener('loadedmetadata', start, { once: true });
    return () => player.removeEventListener('loadedmetadata', start);
  }, [player, clip.start]);

  const select = useCallback((next: number) => {
    if (!segments[next]) return;
    setActiveSegmentId(segments[next].id);
    seek(player, segments[next].start);
    setElapsed(0);
  }, [segments, player, setActiveSegmentId]);

  const toggle = useCallback(() => {
    if (!player) return;
    setProblem('');
    if (!player.paused) player.pause();
    else void player.play().catch(() => setProblem('Playback could not start. Try a different video.'));
  }, [player]);

  useEffect(() => {
    if (!player || !playing) return;
    let frame = 0;
    let last = 0;
    function update(now: number) {
      if (!player) return;
      if (player.currentTime >= clip.end && !player.seeking && !player.ended) seek(player, clip.start);
      if (now - last > 60) {
        setElapsed(Math.min(length, Math.max(0, player.currentTime - clip.start)));
        last = now;
      }
      frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [player, clip, length, playing]);

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (replace || isOpen || e.altKey || e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') setFocus(false);
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); toggle(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        select(index + (e.key === 'ArrowLeft' ? -1 : 1));
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [replace, isOpen, index, select, toggle]);

  return (
    <main className="studio">
      <header className="studio-head">
        <Brand />
        <div className="source-info">
          <strong title={video.name}>{video.name}</strong>
          <span>{video.width} × {video.height} <b>·</b> {clock(video.duration)}</span>
        </div>
        <div className="actions">
          <a href={video.url} download={video.name} className="plain" title="Save source" aria-label="Save source">
            <Download /><span>Save source</span>
          </a>
          <button className="secondary" aria-label="Change video" title="Change video" onClick={() => { player?.pause(); setReplace(true); }}>
            <Replace /><span>Change video</span>
          </button>
          <button className="primary" onClick={() => { player?.pause(); resetProgress(); openExportModal(); }}>
            <ArrowUpFromLine />Export<span>clips</span>
          </button>
        </div>
      </header>
      <div className="work-area">
        <div className="work-left">
          <section className={'viewer' + (focus ? ' expanded' : '')} aria-label="Clip preview">
            <div className="viewer-bar">
              <h2>{clip.name} <small>of {segments.length}</small></h2>
              <div className="actions">
                <span>{aspectRatio}</span>
                <button className="icon" aria-pressed={guides} title="Composition grid" aria-label="Composition grid" onClick={() => setGuides(!guides)}><Grid3X3 /></button>
                <button className="icon" aria-label={focus ? 'Exit focus view' : 'Focus view'} title={focus ? 'Exit focus view' : 'Focus view'} onClick={() => setFocus(!focus)}>
                  {focus ? <Minimize /> : <Maximize />}
                </button>
              </div>
            </div>
            <video ref={setPlayer} src={video.url} preload="auto" playsInline muted={muted} hidden
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
              onEnded={e => {
                const v = e.currentTarget;
                v.currentTime = clip.start;
                if (!isOpen && !replace) void v.play().catch(() => setPlaying(false));
              }} />
            <PortraitPreview videoElement={player} layers={layers} guides={guides} adjust={changeTitle} />
            {problem && <p role="alert">{problem}</p>}
            <div className="transport">
              <input type="range" aria-label="Seek within clip" value={elapsed} min="0" max={length} step=".01"
                style={{ backgroundSize: (100 * elapsed / length) + '% 3px' }}
                onChange={e => {
                  const value = Math.min(length - .001, e.target.valueAsNumber);
                  seek(player, clip.start + value);
                  setElapsed(value);
                }} />
              <div className="transport-row">
                <span className="time">{clock(elapsed)} <em>/ {clock(length)}</em></span>
                <div className="play-buttons">
                  <button className="icon" aria-label="Previous clip" title="Previous clip (←)" disabled={!index} onClick={() => select(index-1)}><SkipBack fill="currentColor" /></button>
                  <button className="play" aria-label={playing ? 'Pause' : 'Play'} title="Play or pause" onClick={toggle}>
                    {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
                  </button>
                  <button className="icon" aria-label="Next clip" title="Next clip (→)" disabled={index === segments.length-1} onClick={() => select(index+1)}><SkipForward fill="currentColor" /></button>
                </div>
                <button className="icon" aria-label={muted ? 'Unmute preview' : 'Mute preview'} title="Preview sound" onClick={() => setMuted(!muted)}>
                  {muted ? <VolumeX /> : <Volume2 />}
                </button>
              </div>
            </div>
          </section>
          <section className="tray" aria-label="Clips">
            <div className="tray-head">
              <h2>Clips <span>{segments.length}</span></h2>
              {pages > 1 && <div className="pager">
                <button className="icon" aria-label="Previous page" disabled={!page} onClick={() => select((page - 1)*pageSize)}><ChevronLeft /></button>
                {page+1} / {pages}
                <button className="icon" aria-label="Next page" disabled={page >= pages-1} onClick={() => select((page+1)*pageSize)}><ChevronRight /></button>
              </div>}
            </div>
            <div className="clip-list">
              {visible.map((item, i) => <button key={item.id} className="clip" aria-pressed={item.id === clip.id}
                ref={item.id === clip.id ? activeCard : undefined} onClick={() => select(page*pageSize+i)}>
                <span>{frames[item.id] ? <img src={frames[item.id]} alt="" /> : <Film />}</span>
                <div><strong>{item.name}</strong><small>{clock(item.start)} – {clock(item.end)}</small></div>
              </button>)}
            </div>
          </section>
        </div>
        <StylePanel title={title} change={changeTitle} image={frames[clip.id]} />
      </div>
      {isOpen && <ExportModal layersAt={layersAt} />}
      {replace && <Dialog title="Change video?" dismiss={() => setReplace(false)}>
        <p className="modal-note">This clears your current edits. Files you already downloaded will stay on your device.</p>
        <div className="actions end">
          <button className="secondary" onClick={() => setReplace(false)}>Keep editing</button>
          <button className="primary" onClick={() => { resetProgress(); resetEditor(); }}>Change video</button>
        </div>
      </Dialog>}
    </main>
  );
}
