import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  LoaderCircle,
  Merge,
  Music,
  Pause,
  Play,
  Plus,
  Scissors,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAudioTracksStore } from '../../store/audioTracksStore';
import { useTimelineStore } from '../../store/timelineStore';
import {
  audioBufferToWavBlob,
  decodeAudioFile,
  renderSequenceToBuffer,
  slicePeaks,
  totalSequenceDuration,
} from '../../utils/audioEngine';
import { formatTimeLong as clock } from '../../utils/timeUtils';
import { triggerDownload } from '../../services/ffmpeg/ffmpegService';

export function AudioStudioPanel() {
  const {
    assets,
    clips,
    selectedClipId,
    playhead,
    masterVolume,
    mixMode,
    loop,
    isBusy,
    error,
    addAsset,
    selectClip,
    setPlayhead,
    setMasterVolume,
    setMixMode,
    setLoop,
    setError,
    updateClip,
    splitClipAt,
    duplicateClip,
    removeClip,
    moveClip,
    mergeWithNext,
    mergeAll,
    clearAll,
  } = useAudioTracksStore();

  const { audioSettings, setAudioSettings } = useTimelineStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const waveRef = useRef<HTMLDivElement>(null);
  const previewCtxRef = useRef<AudioContext | null>(null);
  const previewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const previewRafRef = useRef<number>(0);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isExportingWav, setIsExportingWav] = useState(false);

  const selectedIndex = clips.findIndex(c => c.id === selectedClipId);
  const selectedClip = selectedIndex >= 0 ? clips[selectedIndex] : null;
  const selectedAsset = selectedClip ? assets[selectedClip.assetId] : null;
  const selectedDuration = selectedClip
    ? Math.max(0.2, selectedClip.sourceEnd - selectedClip.sourceStart)
    : 0;
  const totalDuration = useMemo(() => totalSequenceDuration(clips), [clips]);

  // Display full asset waveform so user can drag trim handles freely inside the song
  const fullPeaks = useMemo(() => {
    if (!selectedAsset) return [];
    return slicePeaks(selectedAsset.peaks, selectedAsset.duration, 0, selectedAsset.duration, 76);
  }, [selectedAsset]);

  const stopPreview = () => {
    cancelAnimationFrame(previewRafRef.current);
    try {
      previewSrcRef.current?.stop();
    } catch {
      // already stopped
    }
    previewSrcRef.current = null;
    if (previewCtxRef.current) {
      void previewCtxRef.current.close().catch(() => {});
      previewCtxRef.current = null;
    }
    setIsPreviewing(false);
  };

  useEffect(() => () => stopPreview(), []);
  useEffect(() => {
    stopPreview();
  }, [selectedClipId]);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setIsDecoding(true);
    setError(null);
    try {
      for (const file of Array.from(fileList)) {
        const asset = await decodeAudioFile(file);
        addAsset(asset);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not decode that audio file. Try MP3, WAV, M4A, or OGG.'
      );
    } finally {
      setIsDecoding(false);
    }
  }

  function handlePreviewClip() {
    if (isPreviewing) {
      stopPreview();
      return;
    }
    if (!selectedClip || !selectedAsset) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    previewCtxRef.current = ctx;
    const src = ctx.createBufferSource();
    src.buffer = selectedAsset.buffer;

    const gain = ctx.createGain();
    const peakGain = (selectedClip.volume / 100) * (masterVolume / 100);
    const startOffset = Math.min(selectedDuration - 0.1, Math.max(0, playhead));
    const remaining = Math.max(0.1, selectedDuration - startOffset);

    const now = ctx.currentTime;
    gain.gain.setValueAtTime(peakGain, now);
    if (selectedClip.fadeIn > 0.01 && startOffset < selectedClip.fadeIn) {
      const ratio = startOffset / selectedClip.fadeIn;
      gain.gain.setValueAtTime(Math.max(0.0001, peakGain * ratio), now);
      gain.gain.linearRampToValueAtTime(peakGain, now + (selectedClip.fadeIn - startOffset));
    }
    if (selectedClip.fadeOut > 0.01 && remaining > 0.05) {
      const fadeOutStart = Math.max(now, now + remaining - selectedClip.fadeOut);
      gain.gain.setValueAtTime(peakGain, fadeOutStart);
      gain.gain.linearRampToValueAtTime(0.0001, now + remaining);
    }

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, selectedClip.sourceStart + startOffset, remaining);
    previewSrcRef.current = src;
    setIsPreviewing(true);

    const startedAt = ctx.currentTime;
    const tick = () => {
      if (!previewCtxRef.current) return;
      const elapsed = startOffset + (previewCtxRef.current.currentTime - startedAt);
      if (elapsed >= selectedDuration) {
        stopPreview();
        setPlayhead(0);
        return;
      }
      setPlayhead(elapsed);
      previewRafRef.current = requestAnimationFrame(tick);
    };
    previewRafRef.current = requestAnimationFrame(tick);

    src.onended = () => {
      if (previewSrcRef.current === src) {
        stopPreview();
        setPlayhead(0);
      }
    };
  }

  function handleWavePointer(e: PointerEvent<HTMLDivElement>, mode: 'playhead' | 'start' | 'end') {
    if (!waveRef.current || !selectedClip || !selectedAsset) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = waveRef.current.getBoundingClientRect();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const apply = (clientX: number) => {
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const absTime = pct * selectedAsset.duration;
      if (mode === 'start') {
        updateClip(selectedClip.id, { sourceStart: absTime });
        setPlayhead(0);
      } else if (mode === 'end') {
        updateClip(selectedClip.id, { sourceEnd: absTime });
      } else {
        const clamped = Math.max(selectedClip.sourceStart, Math.min(selectedClip.sourceEnd, absTime));
        setPlayhead(clamped - selectedClip.sourceStart);
      }
    };

    apply(e.clientX);
    target.onpointermove = ev => apply(ev.clientX);
    target.onlostpointercapture = () => {
      target.onpointermove = null;
    };
  }

  async function handleExportWav() {
    if (!clips.length) return;
    setIsExportingWav(true);
    setError(null);
    try {
      const rendered = await renderSequenceToBuffer(clips, assets, {
        masterVolume,
        loop: false,
      });
      if (!rendered) throw new Error('No audio available to export.');
      const blob = audioBufferToWavBlob(rendered);
      const url = URL.createObjectURL(blob);
      triggerDownload(url, 'clipforge-audio-mix.wav');
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export audio mix.');
    } finally {
      setIsExportingWav(false);
    }
  }

  const startPct = selectedAsset ? (selectedClip!.sourceStart / selectedAsset.duration) * 100 : 0;
  const endPct = selectedAsset ? (selectedClip!.sourceEnd / selectedAsset.duration) * 100 : 100;
  const playheadPct =
    selectedAsset && selectedClip
      ? ((selectedClip.sourceStart + Math.min(selectedDuration, playhead)) / selectedAsset.duration) * 100
      : 0;

  return (
    <>
      <section>
        <div className="section-head">
          <h3>Original video audio</h3>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => setAudioSettings({ isMuted: !audioSettings.isMuted })}
          >
            {audioSettings.isMuted ? 'Unmute' : 'Mute'}
          </button>
        </div>
        <div className="slider-row" style={{ marginTop: 0 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {audioSettings.isMuted ? <VolumeX style={{ width: 14, height: 14 }} /> : <Volume2 style={{ width: 14, height: 14 }} />}
            Volume
          </span>
          <input
            type="range"
            aria-label="Original video audio volume"
            min={0}
            max={200}
            step={5}
            disabled={audioSettings.isMuted}
            value={audioSettings.isMuted ? 0 : audioSettings.videoVolume}
            onChange={e => setAudioSettings({ videoVolume: e.target.valueAsNumber, isMuted: false })}
          />
          <output>{audioSettings.isMuted ? 'Muted' : `${audioSettings.videoVolume}%`}</output>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h3>Songs &amp; audio tracks</h3>
          {clips.length > 0 && (
            <button
              type="button"
              className="text-link-btn"
              onClick={() => {
                stopPreview();
                clearAll();
              }}
            >
              Clear all
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
          multiple
          hidden
          onChange={e => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          className="secondary full"
          disabled={isDecoding || isBusy}
          onClick={() => fileInputRef.current?.click()}
        >
          {isDecoding ? (
            <>
              <LoaderCircle className="spinning" />
              Decoding audio…
            </>
          ) : (
            <>
              <Plus />
              Add song (MP3, WAV, M4A…)
            </>
          )}
        </button>

        {error && (
          <p role="alert" style={{ color: 'var(--danger)', fontSize: 12, margin: '8px 0 0' }}>
            {error}
          </p>
        )}

        {clips.length === 0 ? (
          <div className="audio-empty">
            <Music />
            <strong>No songs added yet</strong>
            <small>Add one or more songs to cut, trim, reorder, fade, and merge them into your shorts.</small>
          </div>
        ) : (
          <div className="audio-timeline">
            <div className="inline-row" style={{ marginTop: 10 }}>
              <span style={{ fontSize: 11.5, color: 'var(--soft)' }}>
                Track sequence ({clips.length} {clips.length === 1 ? 'clip' : 'clips'})
              </span>
              <span className="audio-mono">{clock(totalDuration)} total</span>
            </div>

            <div className="audio-track-strip" role="list" aria-label="Audio track sequence">
              {clips.map((c, idx) => {
                const dur = Math.max(0.2, c.sourceEnd - c.sourceStart);
                const selected = c.id === selectedClipId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="listitem"
                    className={'audio-clip-pill' + (selected ? ' active' : '')}
                    style={{ '--clip-color': c.color } as React.CSSProperties}
                    onClick={() => selectClip(c.id)}
                  >
                    <strong>{idx + 1}. {c.name}</strong>
                    <small>{clock(dur)}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {selectedClip && selectedAsset && (
        <section>
          <div className="section-head">
            <h3>Edit clip ({selectedIndex + 1}/{clips.length})</h3>
            <span className="audio-mono">{clock(selectedDuration)}</span>
          </div>

          <div
            ref={waveRef}
            className="wave-editor"
            onPointerDown={e => handleWavePointer(e, 'playhead')}
            role="group"
            aria-label="Audio waveform editor"
          >
            <div className="wave-bars" aria-hidden="true">
              {fullPeaks.map((p, i) => {
                const pct = ((i + 0.5) / fullPeaks.length) * 100;
                const inside = pct >= startPct && pct <= endPct;
                return (
                  <span
                    key={i}
                    style={{
                      height: `${Math.max(10, Math.round(p * 100))}%`,
                      background: inside ? selectedClip.color : 'rgba(255,255,255,0.16)',
                    }}
                  />
                );
              })}
            </div>

            {/* Dimmed trimmed-out areas */}
            <div className="wave-mask left" style={{ width: `${startPct}%` }} />
            <div className="wave-mask right" style={{ width: `${100 - endPct}%` }} />

            {/* Draggable trim handles */}
            <div
              className="wave-handle"
              style={{ left: `${startPct}%` }}
              title="Drag to trim start"
              onPointerDown={e => handleWavePointer(e, 'start')}
            />
            <div
              className="wave-handle"
              style={{ left: `${endPct}%` }}
              title="Drag to trim end"
              onPointerDown={e => handleWavePointer(e, 'end')}
            />

            {/* Playhead */}
            <div className="wave-playhead" style={{ left: `${playheadPct}%` }} />
          </div>

          <div className="audio-time-row">
            <span>In: {clock(selectedClip.sourceStart)}</span>
            <span style={{ color: '#ddd6fe' }}>Cut: {clock(selectedClip.sourceStart + playhead)}</span>
            <span>Out: {clock(selectedClip.sourceEnd)}</span>
          </div>

          {/* Primary clip editing toolbar */}
          <div className="audio-toolbar">
            <button type="button" className="audio-tool-btn primary-mini" onClick={handlePreviewClip}>
              {isPreviewing ? <Pause style={{ width: 13, height: 13 }} /> : <Play style={{ width: 13, height: 13 }} />}
              <span>{isPreviewing ? 'Stop' : 'Play'}</span>
            </button>
            <button
              type="button"
              className="audio-tool-btn"
              disabled={selectedDuration < 0.6}
              title="Cut clip into two parts at the white playhead"
              onClick={() => {
                stopPreview();
                const at = playhead > 0.25 && playhead < selectedDuration - 0.25
                  ? playhead
                  : selectedDuration / 2;
                splitClipAt(selectedClip.id, at);
              }}
            >
              <Scissors style={{ width: 13, height: 13 }} />
              <span>Cut</span>
            </button>
            <button
              type="button"
              className="audio-tool-btn"
              title="Duplicate clip"
              onClick={() => duplicateClip(selectedClip.id)}
            >
              <Copy style={{ width: 13, height: 13 }} />
              <span>Copy</span>
            </button>
            <button
              type="button"
              className="audio-tool-btn"
              disabled={selectedIndex === 0}
              title="Move left"
              aria-label="Move clip earlier"
              onClick={() => moveClip(selectedClip.id, -1)}
            >
              <ArrowLeft style={{ width: 13, height: 13 }} />
            </button>
            <button
              type="button"
              className="audio-tool-btn"
              disabled={selectedIndex >= clips.length - 1}
              title="Move right"
              aria-label="Move clip later"
              onClick={() => moveClip(selectedClip.id, 1)}
            >
              <ArrowRight style={{ width: 13, height: 13 }} />
            </button>
            <button
              type="button"
              className="audio-tool-btn danger"
              title="Delete clip"
              aria-label="Delete clip"
              onClick={() => {
                stopPreview();
                removeClip(selectedClip.id);
              }}
            >
              <Trash2 style={{ width: 13, height: 13 }} />
            </button>
          </div>

          {selectedIndex < clips.length - 1 && (
            <button
              type="button"
              className="secondary full"
              style={{ marginTop: 8, height: 34, fontSize: 12 }}
              disabled={isBusy}
              onClick={() => {
                stopPreview();
                void mergeWithNext(selectedClip.id);
              }}
            >
              <Merge style={{ width: 14, height: 14 }} />
              Merge with next clip
            </button>
          )}

          {/* Per-clip trim, volume & fades */}
          <div className="slider-row">
            <span>Volume</span>
            <input
              type="range"
              min={0}
              max={150}
              step={5}
              aria-label="Selected song clip volume"
              value={selectedClip.volume}
              onChange={e => updateClip(selectedClip.id, { volume: e.target.valueAsNumber })}
            />
            <output>{selectedClip.volume}%</output>
          </div>
          <div className="slider-row">
            <span>Fade in</span>
            <input
              type="range"
              min={0}
              max={Math.min(10, Number((selectedDuration / 2).toFixed(1)))}
              step={0.1}
              aria-label="Fade in duration"
              value={selectedClip.fadeIn}
              onChange={e => updateClip(selectedClip.id, { fadeIn: e.target.valueAsNumber })}
            />
            <output>{selectedClip.fadeIn.toFixed(1)}s</output>
          </div>
          <div className="slider-row">
            <span>Fade out</span>
            <input
              type="range"
              min={0}
              max={Math.min(10, Number((selectedDuration / 2).toFixed(1)))}
              step={0.1}
              aria-label="Fade out duration"
              value={selectedClip.fadeOut}
              onChange={e => updateClip(selectedClip.id, { fadeOut: e.target.valueAsNumber })}
            />
            <output>{selectedClip.fadeOut.toFixed(1)}s</output>
          </div>
          <p className="field-note">
            Drag the purple bars to trim. Click anywhere on the waveform to move the cut playhead, then click Cut.
          </p>
        </section>
      )}

      {clips.length > 0 && (
        <section>
          <div className="section-head">
            <h3>Mix &amp; sync</h3>
          </div>

          <div className="slider-row" style={{ marginTop: 0 }}>
            <span>Music level</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              aria-label="Master music volume"
              value={masterVolume}
              onChange={e => setMasterVolume(e.target.valueAsNumber)}
            />
            <output>{masterVolume}%</output>
          </div>

          <label className="inline-row">
            Loop song to fill clip
            <input
              type="checkbox"
              role="switch"
              checked={loop}
              onChange={e => setLoop(e.target.checked)}
            />
          </label>

          <label className="inline-row" style={{ gap: 8 }}>
            <span style={{ whiteSpace: 'nowrap' }}>Timing</span>
            <select
              aria-label="Music sync mode"
              style={{ height: 32, fontSize: 12, maxWidth: 180 }}
              value={mixMode}
              onChange={e => setMixMode(e.target.value as 'per_clip' | 'continuous')}
            >
              <option value="per_clip">Restart on each short</option>
              <option value="continuous">Flow across full video</option>
            </select>
          </label>

          <div className="audio-mix-actions">
            {clips.length > 1 && (
              <button
                type="button"
                className="secondary"
                disabled={isBusy}
                onClick={() => {
                  stopPreview();
                  void mergeAll();
                }}
              >
                {isBusy ? <LoaderCircle className="spinning" /> : <Merge />}
                Merge all ({clips.length})
              </button>
            )}
            <button
              type="button"
              className="secondary"
              disabled={isExportingWav}
              onClick={() => void handleExportWav()}
            >
              {isExportingWav ? <LoaderCircle className="spinning" /> : <Download />}
              Save .WAV
            </button>
          </div>
        </section>
      )}
    </>
  );
}
