import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Film,
  Grid3X3,
  Maximize,
  Minimize,
  Pause,
  Play,
  Plus,
  Replace,
  Share2,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Brand, Dialog } from '../layout/Chrome';
import { PortraitPreview } from '../editor/PortraitPreview';
import { ExportModal } from '../export/ExportModal';
import { PublishModal } from '../export/PublishModal';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useExportStore } from '../../store/exportStore';
import { useAudioTracksStore } from '../../store/audioTracksStore';
import { loadClipFrames } from '../../services/video/thumbnailService';
import { getMusicStartOffset, renderSequenceToBuffer } from '../../utils/audioEngine';
import { formatTimeLong as clock } from '../../utils/timeUtils';
import { partLabel, defaultTitle, parseClockInput, splitVideo, type Title } from '../../utils/clips';
import type { VideoMetadata } from '../../types/video';
import { StylePanel } from './StylePanel';

const pageSize = 12;

function seek(player: HTMLVideoElement | null, seconds: number) {
  if (player && player.readyState >= 1) player.currentTime = seconds;
}

export function BatchClipperStudio({ video }: { video: VideoMetadata }) {
  const {
    segments,
    activeSegmentId,
    setActiveSegmentId,
    setSegments,
    updateSegment,
    deleteSegment,
    addSegment,
    audioSettings,
  } = useTimelineStore();
  const { aspectRatio, resetEditor } = useEditorStore();
  const { isOpen, openExportModal, resetProgress } = useExportStore();
  const audioClips = useAudioTracksStore(s => s.clips);
  const audioAssets = useAudioTracksStore(s => s.assets);
  const musicMasterVolume = useAudioTracksStore(s => s.masterVolume);
  const musicMixMode = useAudioTracksStore(s => s.mixMode);
  const musicLoop = useAudioTracksStore(s => s.loop);
  const musicCtxRef = useRef<AudioContext | null>(null);
  const musicSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const musicBufferRef = useRef<AudioBuffer | null>(null);
  const [musicVersion, setMusicVersion] = useState(0);
  const [seekVersion, setSeekVersion] = useState(0);
  const index = Math.max(0, segments.findIndex(s => s.id === activeSegmentId));
  const clip = segments[index];
  const length = clip.end - clip.start;

  const [title, setTitle] = useState<Title>(defaultTitle);
  const changeTitle = (patch: Partial<Title>) => setTitle(old => ({ ...old, ...patch }));
  const [replace, setReplace] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishedFiles, setPublishedFiles] = useState<{ name: string; url: string }[]>([]);
  const [focus, setFocus] = useState(false);
  const [guides, setGuides] = useState(false);
  const [player, setPlayer] = useState<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [jumpValue, setJumpValue] = useState('');
  const [chunkSeconds, setChunkSeconds] = useState(30);
  const [showTiming, setShowTiming] = useState(true);
  const [startDraft, setStartDraft] = useState('');
  const [endDraft, setEndDraft] = useState('');
  const [timingError, setTimingError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [problem, setProblem] = useState('');
  const [frames, setFrames] = useState<Record<string, string>>({});
  const activeCard = useRef<HTMLButtonElement>(null);

  const page = Math.floor(index / pageSize);
  const pages = Math.ceil(segments.length / pageSize);
  const visible = useMemo(
    () => segments.slice(page * pageSize, (page + 1) * pageSize),
    [segments, page]
  );

  const layersAt = useCallback(
    (number: number) => {
      const text = partLabel(title.text, title.number, number);
      return title.enabled && text ? [{ ...title, text }] : [];
    },
    [title]
  );
  const layers = useMemo(() => layersAt(index + 1), [layersAt, index]);

  const openExport = useCallback(() => {
    player?.pause();
    resetProgress();
    openExportModal();
  }, [player, resetProgress, openExportModal]);

  useEffect(() => {
    if (!focus) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = old;
    };
  }, [focus]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Keep timing editor fields synced with the currently active clip
  useEffect(() => {
    if (!clip) return;
    setStartDraft(clock(clip.start));
    setEndDraft(clock(clip.end));
    setTimingError('');
  }, [clip?.id, clip?.start, clip?.end]);

  const applyTiming = (nextStartRaw: string, nextEndRaw: string) => {
    if (!clip) return;
    const parsedStart = parseClockInput(nextStartRaw);
    const parsedEnd = parseClockInput(nextEndRaw);
    if (parsedStart === null || parsedEnd === null) {
      setTimingError('Use MM:SS or seconds (e.g. 1:30 or 90).');
      return;
    }
    const s = Math.max(0, Math.min(video.duration - 0.5, parsedStart));
    const e = Math.max(s + 0.5, Math.min(video.duration, parsedEnd));
    if (e - s < 0.5) {
      setTimingError('Clip must be at least 0.5s long.');
      return;
    }
    setTimingError('');
    updateSegment(clip.id, { start: Number(s.toFixed(2)), end: Number(e.toFixed(2)) });
    seek(player, s);
    setElapsed(0);
    setSeekVersion(v => v + 1);
  };

  const handleDeleteClip = (id: string) => {
    if (segments.length <= 1) return;
    const targetIdx = segments.findIndex(s => s.id === id);
    const isDeletingActive = id === activeSegmentId;
    const neighbor =
      targetIdx >= 0 ? segments[targetIdx + 1] || segments[targetIdx - 1] : undefined;
    deleteSegment(id);
    if (isDeletingActive && neighbor) {
      setActiveSegmentId(neighbor.id);
      seek(player, neighbor.start);
      setElapsed(0);
    }
  };

  const handleReslice = (seconds: number) => {
    setChunkSeconds(seconds);
    const sliced = splitVideo(video.duration, seconds);
    if (!sliced.length) return;
    setSegments(sliced);
    setActiveSegmentId(sliced[0].id);
    seek(player, 0);
    setElapsed(0);
  };

  const handleAddClip = () => {
    const start = Math.max(0, Math.min(video.duration - 1, clip ? clip.end : 0));
    const fallbackStart = start >= video.duration - 1 ? 0 : start;
    const end = Math.min(video.duration, fallbackStart + chunkSeconds);
    const name = `Clip ${String(segments.length + 1).padStart(2, '0')}`;
    addSegment(Number(fallbackStart.toFixed(1)), Number(Math.max(fallbackStart + 1, end).toFixed(1)), name);
    seek(player, fallbackStart);
    setElapsed(0);
  };

  // Pre-render the active clip's edited music buffer for smooth live preview sync
  useEffect(() => {
    let cancelled = false;
    if (!audioClips.length) {
      musicBufferRef.current = null;
      return;
    }
    void renderSequenceToBuffer(audioClips, audioAssets, {
      targetDuration: Math.max(0.5, length),
      startOffset: getMusicStartOffset(clip.start, musicMixMode),
      loop: musicLoop,
      masterVolume: musicMasterVolume,
    }).then(buf => {
      if (!cancelled) {
        musicBufferRef.current = buf;
        setMusicVersion(v => v + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [audioClips, audioAssets, length, clip.start, musicMixMode, musicLoop, musicMasterVolume]);

  // Keep preview video element synced with Audio tab volume / mute settings
  useEffect(() => {
    if (!player) return;
    player.muted = muted || audioSettings.isMuted;
    player.volume = Math.min(1, Math.max(0, audioSettings.videoVolume / 100));
  }, [player, muted, audioSettings.isMuted, audioSettings.videoVolume]);

  // Start / stop edited song mix alongside video playback
  useEffect(() => {
    const stopMusic = () => {
      try { musicSrcRef.current?.stop(); } catch { /* ignore */ }
      musicSrcRef.current = null;
      if (musicCtxRef.current) {
        void musicCtxRef.current.close().catch(() => {});
        musicCtxRef.current = null;
      }
    };

    if (!playing || muted || !audioClips.length || !player || !musicBufferRef.current) {
      stopMusic();
      return stopMusic;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return stopMusic;

    const ctx = new AudioCtx();
    musicCtxRef.current = ctx;
    const src = ctx.createBufferSource();
    src.buffer = musicBufferRef.current;
    src.connect(ctx.destination);
    const offset = Math.max(0, Math.min(musicBufferRef.current.duration - 0.05, player.currentTime - clip.start));
    src.start(ctx.currentTime, offset);
    musicSrcRef.current = src;

    return stopMusic;
  }, [playing, muted, audioClips, player, clip.start, musicVersion, seekVersion]);

  useEffect(
    () =>
      loadClipFrames(video.url, visible, (id, img) =>
        setFrames(old => ({ ...old, [id]: img }))
      ),
    [video.url, visible]
  );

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

  const select = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(segments.length - 1, next));
      if (!segments[clamped]) return;
      setActiveSegmentId(segments[clamped].id);
      seek(player, segments[clamped].start);
      setElapsed(0);
    },
    [segments, player, setActiveSegmentId]
  );

  const toggle = useCallback(() => {
    if (!player) return;
    setProblem('');
    if (!player.paused) player.pause();
    else
      void player
        .play()
        .catch(() => setProblem('Playback could not start. Try a different video.'));
  }, [player]);

  useEffect(() => {
    if (!player || !playing) return;
    let frame = 0;
    let last = 0;
    function update(now: number) {
      if (!player) return;
      if (player.currentTime >= clip.end && !player.seeking && !player.ended) {
        seek(player, clip.start);
      }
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
      if (
        replace ||
        isOpen ||
        publishOpen ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'Escape') setFocus(false);
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        toggle();
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        select(index + (e.key === 'ArrowLeft' ? -1 : 1));
      }
      if (e.key.toLowerCase() === 'g') setGuides(old => !old);
      if (e.key.toLowerCase() === 'f') setFocus(old => !old);
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [replace, isOpen, publishOpen, index, select, toggle]);

  return (
    <main className="studio">
      <header className="studio-head">
        <Brand />
        <div className="source-info">
          <strong title={video.name}>{video.name}</strong>
          <span className="source-meta-pill">
            {video.width}×{video.height} · {clock(video.duration)}
          </span>
          <span className="source-count-pill">{segments.length} shorts</span>
        </div>
        <div className="actions">
          <a
            href={video.url}
            download={video.name}
            className="plain"
            title="Save source video"
            aria-label="Save source"
          >
            <Download />
            <span>Save source</span>
          </a>
          <button
            className="secondary"
            aria-label="Change video"
            title="Change video"
            onClick={() => {
              player?.pause();
              setReplace(true);
            }}
          >
            <Replace />
            <span>Change video</span>
          </button>
          <button
            className="secondary"
            aria-label="Post to YouTube or Instagram"
            title="Post to YouTube or Instagram"
            onClick={() => {
              player?.pause();
              setPublishOpen(true);
            }}
          >
            <Share2 />
            <span>Post</span>
          </button>
          <button className="primary" onClick={openExport}>
            <ArrowUpFromLine />
            <span>Export {segments.length}</span>
          </button>
        </div>
      </header>

      <div className="work-area">
        <div className="work-left">
          <section className={'viewer' + (focus ? ' expanded' : '')} aria-label="Clip preview">
            <div className="viewer-bar">
              <div className="viewer-title">
                <h2>
                  {clip.name} <small>/ {segments.length}</small>
                </h2>
                <span className="viewer-range">
                  {clock(clip.start)} – {clock(clip.end)}
                </span>
              </div>
              <div className="actions">
                <span className="ratio-badge">{aspectRatio}</span>
                <button
                  className="icon"
                  aria-pressed={guides}
                  title="Toggle rule-of-thirds grid (G)"
                  aria-label="Composition grid"
                  onClick={() => setGuides(!guides)}
                >
                  <Grid3X3 />
                </button>
                <button
                  className="icon"
                  aria-label={focus ? 'Exit focus view' : 'Focus view'}
                  title={focus ? 'Exit focus view (F / Esc)' : 'Focus view (F)'}
                  onClick={() => setFocus(!focus)}
                >
                  {focus ? <Minimize /> : <Maximize />}
                </button>
              </div>
            </div>

            <video
              ref={setPlayer}
              src={video.url}
              preload="auto"
              playsInline
              muted={muted}
              hidden
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={e => {
                const v = e.currentTarget;
                v.currentTime = clip.start;
                if (!isOpen && !replace) void v.play().catch(() => setPlaying(false));
              }}
            />

            <PortraitPreview
              videoElement={player}
              layers={layers}
              guides={guides}
              adjust={changeTitle}
            />

            {problem && <p role="alert">{problem}</p>}

            <div className="transport">
              <input
                type="range"
                className="seek-bar"
                aria-label="Seek within clip"
                value={elapsed}
                min="0"
                max={length}
                step=".01"
                style={{ backgroundSize: (100 * elapsed) / Math.max(0.01, length) + '% 4px' }}
                onChange={e => {
                  const value = Math.min(length - 0.001, e.target.valueAsNumber);
                  seek(player, clip.start + value);
                  setElapsed(value);
                  setSeekVersion(v => v + 1);
                }}
              />
              <div className="transport-row">
                <span className="time">
                  {clock(elapsed)} <em>/ {clock(length)}</em>
                </span>
                <div className="play-buttons">
                  <button
                    className="icon"
                    aria-label="Previous clip"
                    title="Previous clip (←)"
                    disabled={!index}
                    onClick={() => select(index - 1)}
                  >
                    <SkipBack fill="currentColor" />
                  </button>
                  <button
                    className="play"
                    aria-label={playing ? 'Pause' : 'Play'}
                    title="Play or pause (Space)"
                    onClick={toggle}
                  >
                    {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" style={{ marginLeft: 2 }} />}
                  </button>
                  <button
                    className="icon"
                    aria-label="Next clip"
                    title="Next clip (→)"
                    disabled={index === segments.length - 1}
                    onClick={() => select(index + 1)}
                  >
                    <SkipForward fill="currentColor" />
                  </button>
                </div>
                <div className="transport-right">
                  <span className="kbd-hint">Space · ← →</span>
                  <button
                    className="icon"
                    aria-label={muted ? 'Unmute preview' : 'Mute preview'}
                    title="Preview sound"
                    onClick={() => setMuted(!muted)}
                  >
                    {muted ? <VolumeX /> : <Volume2 />}
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="tray" aria-label="Clips">
            <div className="tray-head">
              <div className="tray-title">
                <h2>Clips</h2>
                <span>{segments.length}</span>
                <button
                  type="button"
                  className={'timing-toggle' + (showTiming ? ' active' : '')}
                  aria-pressed={showTiming}
                  onClick={() => setShowTiming(v => !v)}
                  title="Show/hide clip start and end time editor"
                >
                  <Clock style={{ width: 12, height: 12 }} />
                  <span>Timing</span>
                </button>
              </div>
              <div className="tray-controls">
                <label className="slice-select" title="Re-slice full video by clip length">
                  <span>Every</span>
                  <select
                    aria-label="Clip duration preset"
                    value={chunkSeconds}
                    onChange={e => handleReslice(Number(e.target.value))}
                  >
                    {[15, 30, 45, 60, 90, 120].map(sec => (
                      <option key={sec} value={sec}>
                        {sec}s
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="add-clip-btn"
                  onClick={handleAddClip}
                  title="Add a new clip"
                >
                  <Plus style={{ width: 13, height: 13 }} />
                  <span>Add</span>
                </button>
                {segments.length > 12 && (
                  <form
                    className="jump-form"
                    onSubmit={e => {
                      e.preventDefault();
                      const n = Number(jumpValue);
                      if (Number.isInteger(n) && n >= 1 && n <= segments.length) {
                        select(n - 1);
                        setJumpValue('');
                      }
                    }}
                  >
                    <label htmlFor="jump-clip">Go to</label>
                    <input
                      id="jump-clip"
                      type="number"
                      min={1}
                      max={segments.length}
                      placeholder={String(index + 1)}
                      value={jumpValue}
                      onChange={e => setJumpValue(e.target.value)}
                    />
                  </form>
                )}
                {pages > 1 && (
                  <div className="pager">
                    <button
                      className="icon"
                      aria-label="Previous page"
                      disabled={!page}
                      onClick={() => select((page - 1) * pageSize)}
                    >
                      <ChevronLeft />
                    </button>
                    <span>
                      {page + 1} / {pages}
                    </span>
                    <button
                      className="icon"
                      aria-label="Next page"
                      disabled={page >= pages - 1}
                      onClick={() => select((page + 1) * pageSize)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="clip-list">
              {visible.map((item, i) => (
                <div
                  key={item.id}
                  className={'clip' + (item.id === clip.id ? ' active' : '')}
                >
                  <button
                    type="button"
                    className="clip-select"
                    aria-pressed={item.id === clip.id}
                    ref={item.id === clip.id ? activeCard : undefined}
                    onClick={() => select(page * pageSize + i)}
                  >
                    <span className="clip-thumb">
                      {frames[item.id] ? <img src={frames[item.id]} alt="" /> : <Film />}
                    </span>
                    <div className="clip-meta">
                      <strong>{item.name}</strong>
                      <small>
                        {clock(item.start)} – {clock(item.end)}
                      </small>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="clip-delete"
                    disabled={segments.length <= 1}
                    title={segments.length <= 1 ? 'Keep at least one clip' : `Delete ${item.name}`}
                    aria-label={`Delete ${item.name}`}
                    onClick={() => handleDeleteClip(item.id)}
                  >
                    <Trash2 style={{ width: 13, height: 13 }} />
                  </button>
                </div>
              ))}
            </div>

            {showTiming && clip && (
              <form
                className="timing-bar"
                onSubmit={e => {
                  e.preventDefault();
                  applyTiming(startDraft, endDraft);
                }}
              >
                <span className="timing-label">
                  <strong>{clip.name}</strong>
                  <small>({(clip.end - clip.start).toFixed(1)}s)</small>
                </span>
                <div className="timing-inputs">
                  <label>
                    <span>Start</span>
                    <input
                      type="text"
                      aria-label="Clip start time"
                      value={startDraft}
                      onChange={e => setStartDraft(e.target.value)}
                      onBlur={() => applyTiming(startDraft, endDraft)}
                    />
                    <button
                      type="button"
                      className="timing-pin"
                      title="Set start to current playback time"
                      onClick={() => {
                        const now = clip.start + elapsed;
                        applyTiming(String(now), endDraft);
                      }}
                    >
                      Now
                    </button>
                  </label>
                  <span className="timing-sep">–</span>
                  <label>
                    <span>End</span>
                    <input
                      type="text"
                      aria-label="Clip end time"
                      value={endDraft}
                      onChange={e => setEndDraft(e.target.value)}
                      onBlur={() => applyTiming(startDraft, endDraft)}
                    />
                    <button
                      type="button"
                      className="timing-pin"
                      title="Set end to current playback time"
                      onClick={() => {
                        const now = clip.start + elapsed;
                        applyTiming(startDraft, String(now));
                      }}
                    >
                      Now
                    </button>
                  </label>
                  <button type="submit" className="timing-apply">
                    Apply
                  </button>
                </div>
                {timingError && <span className="timing-err" role="alert">{timingError}</span>}
              </form>
            )}
          </section>
        </div>

        <StylePanel
          title={title}
          change={changeTitle}
          image={frames[clip.id]}
          clipCount={segments.length}
          activeNumber={index + 1}
          onExport={openExport}
        />
      </div>

      {isOpen && (
        <ExportModal
          layersAt={layersAt}
          onPublish={files => {
            setPublishedFiles(files);
            setPublishOpen(true);
          }}
        />
      )}

      {publishOpen && (
        <PublishModal
          files={publishedFiles}
          dismiss={() => setPublishOpen(false)}
          onNeedExport={openExport}
        />
      )}

      {replace && (
        <Dialog title="Change video?" dismiss={() => setReplace(false)}>
          <p className="modal-note">
            This clears your current styling session. Clips you already downloaded stay safely on your device.
          </p>
          <div className="actions end">
            <button className="secondary" onClick={() => setReplace(false)}>
              Keep working
            </button>
            <button
              className="primary"
              onClick={() => {
                resetProgress();
                resetEditor();
              }}
            >
              Change video
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
