import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  Scissors,
  Copy,
  Trash2,
  Plus,
  ZoomIn,
  ZoomOut,
  Layers,
  Music,
  Subtitles as SubtitlesIcon,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useCaptionsStore } from '../../store/captionsStore';
import { formatTime } from '../../utils/timeUtils';

export const Timeline: React.FC = () => {
  const { video, currentTime, setCurrentTime, keyframes } = useEditorStore();
  const {
    segments,
    activeSegmentId,
    setActiveSegmentId,
    addSegment,
    deleteSegment,
    duplicateSegment,
    splitSegmentAtTime,
    trimActiveStart,
    trimActiveEnd,
    zoom,
    setZoom,
    thumbnails,
    waveform,
  } = useTimelineStore();

  const { subtitles, setSelectedSubtitleId } = useCaptionsStore();

  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [trimmingHandle, setTrimmingHandle] = useState<'start' | 'end' | null>(null);

  const duration = video?.duration || 10;
  const activeSegment = segments.find((s) => s.id === activeSegmentId) || segments[0];

  // Pixel width multiplier based on zoom
  const basePixelsPerSecond = 80;
  const pixelsPerSecond = basePixelsPerSecond * zoom;
  const totalTimelineWidth = Math.max(800, duration * pixelsPerSecond);

  const handleTimelinePointerDown = (e: React.PointerEvent) => {
    if (trimmingHandle) return;
    const track = timelineTrackRef.current;
    if (!track) return;

    const rect = track.getBoundingClientRect();
    const scrollLeft = track.scrollLeft;
    const clickX = e.clientX - rect.left + scrollLeft;
    const time = Math.min(duration, Math.max(0, clickX / pixelsPerSecond));

    setCurrentTime(time);
    setIsScrubbing(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleTimelinePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const track = timelineTrackRef.current;
      if (!track) return;

      const rect = track.getBoundingClientRect();
      const scrollLeft = track.scrollLeft;
      const clickX = e.clientX - rect.left + scrollLeft;
      const time = Math.min(duration, Math.max(0, clickX / pixelsPerSecond));

      if (trimmingHandle === 'start') {
        trimActiveStart(time);
        setCurrentTime(time);
      } else if (trimmingHandle === 'end') {
        trimActiveEnd(time);
        setCurrentTime(time);
      } else if (isScrubbing) {
        setCurrentTime(time);
      }
    },
    [duration, isScrubbing, pixelsPerSecond, setCurrentTime, trimActiveEnd, trimActiveStart, trimmingHandle]
  );

  const handleTimelinePointerUp = (e: React.PointerEvent) => {
    setIsScrubbing(false);
    setTrimmingHandle(null);
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  if (!video) return null;

  return (
    <div className="h-48 bg-zinc-950 border-t border-zinc-800 flex flex-col select-none shrink-0 z-20">
      {/* Timeline Controls Toolbar */}
      <div className="h-9 bg-zinc-900/90 border-b border-zinc-800 px-4 flex items-center justify-between text-xs">
        {/* Left: Segment Tools */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => splitSegmentAtTime(activeSegmentId, currentTime)}
            title="Split Clip at Playhead (S)"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition"
          >
            <Scissors className="w-3.5 h-3.5 text-purple-400" />
            <span className="text-[11px] font-medium">Split</span>
          </button>

          <button
            onClick={() => duplicateSegment(activeSegmentId)}
            title="Duplicate Active Clip"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition"
          >
            <Copy className="w-3.5 h-3.5 text-zinc-400" />
            <span className="text-[11px] font-medium">Duplicate</span>
          </button>

          <button
            onClick={() => deleteSegment(activeSegmentId)}
            disabled={segments.length <= 1}
            title="Delete Active Clip"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-rose-900/50 text-zinc-300 hover:text-rose-300 disabled:opacity-40 transition"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-[11px] font-medium">Delete</span>
          </button>

          <div className="h-4 w-px bg-zinc-800 mx-1" />

          <button
            onClick={() => addSegment(currentTime, Math.min(duration, currentTime + 5))}
            className="flex items-center gap-1 px-2 py-1 rounded bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="text-[11px] font-medium">New Clip</span>
          </button>
        </div>

        {/* Active Clip Info */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-zinc-400">
            Active: <strong className="text-zinc-200">{activeSegment.name}</strong> (
            {formatTime(activeSegment.start)} - {formatTime(activeSegment.end)}, len:{' '}
            {(activeSegment.end - activeSegment.start).toFixed(1)}s)
          </span>
        </div>

        {/* Right: Zoom controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setZoom(zoom - 0.2)}
            className="p-1 hover:text-white text-zinc-400 transition"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min="0.5"
            max="3"
            step="0.1"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-16 h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
          <button
            onClick={() => setZoom(zoom + 0.2)}
            className="p-1 hover:text-white text-zinc-400 transition"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Multi-Track Scrollable Timeline */}
      <div
        ref={timelineTrackRef}
        onPointerDown={handleTimelinePointerDown}
        onPointerMove={handleTimelinePointerMove}
        onPointerUp={handleTimelinePointerUp}
        className="flex-1 overflow-x-auto overflow-y-hidden relative bg-zinc-950 p-2 cursor-pointer select-none"
      >
        <div
          style={{ width: `${totalTimelineWidth}px` }}
          className="relative h-full flex flex-col justify-between"
        >
          {/* Track 1: Ruler & Timecode Ticks */}
          <div className="h-5 border-b border-zinc-800/80 relative flex items-center">
            {Array.from({ length: Math.ceil(duration) + 1 }).map((_, sec) => {
              const x = sec * pixelsPerSecond;
              return (
                <div
                  key={sec}
                  style={{ left: `${x}px` }}
                  className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                >
                  <span className="text-[9px] font-mono text-zinc-500 -translate-x-1/2">
                    {formatTime(sec)}
                  </span>
                  <div className="w-px h-1.5 bg-zinc-700" />
                </div>
              );
            })}
          </div>

          {/* Track 2: Video Thumbnail Filmstrip & Clip Segments */}
          <div className="h-14 relative bg-zinc-900/80 rounded-lg overflow-hidden border border-zinc-800 flex items-center">
            {/* Filmstrip Background frames */}
            <div className="absolute inset-0 flex overflow-hidden opacity-40 pointer-events-none">
              {thumbnails.length > 0 ? (
                thumbnails.map((t, idx) => (
                  <img
                    key={idx}
                    src={t.dataUrl}
                    alt=""
                    className="h-full object-cover shrink-0 border-r border-black/30"
                  />
                ))
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-600">
                  Video Frames
                </div>
              )}
            </div>

            {/* Interactive Clip Segments */}
            {segments.map((seg) => {
              const segLeft = seg.start * pixelsPerSecond;
              const segWidth = (seg.end - seg.start) * pixelsPerSecond;
              const isActive = seg.id === activeSegmentId;

              return (
                <div
                  key={seg.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSegmentId(seg.id);
                  }}
                  style={{
                    left: `${segLeft}px`,
                    width: `${segWidth}px`,
                  }}
                  className={`absolute top-1 bottom-1 rounded-md flex items-center justify-between px-2 cursor-pointer transition-shadow ${
                    isActive
                      ? 'border-2 border-purple-400 bg-purple-600/30 shadow-lg shadow-purple-500/20'
                      : 'border border-zinc-700 bg-zinc-800/60 hover:bg-zinc-800/80'
                  }`}
                >
                  {/* Left Trim Handle */}
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setActiveSegmentId(seg.id);
                      setTrimmingHandle('start');
                      (e.target as HTMLElement).setPointerCapture(e.pointerId);
                    }}
                    className="absolute -left-1 top-0 bottom-0 w-3 bg-purple-500 hover:bg-purple-400 rounded-l cursor-ew-resize flex items-center justify-center z-10"
                  >
                    <div className="w-0.5 h-3 bg-white/80 rounded-full" />
                  </div>

                  {/* Label */}
                  <span className="text-[11px] font-bold text-white truncate drop-shadow pointer-events-none pl-2">
                    {seg.name}
                  </span>

                  {/* Right Trim Handle */}
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setActiveSegmentId(seg.id);
                      setTrimmingHandle('end');
                      (e.target as HTMLElement).setPointerCapture(e.pointerId);
                    }}
                    className="absolute -right-1 top-0 bottom-0 w-3 bg-purple-500 hover:bg-purple-400 rounded-r cursor-ew-resize flex items-center justify-center z-10"
                  >
                    <div className="w-0.5 h-3 bg-white/80 rounded-full" />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Track 3: Audio Waveform Track */}
          <div className="h-6 relative bg-zinc-900/40 rounded flex items-center px-1 border border-zinc-800/40">
            <Music className="w-3 h-3 text-zinc-500 mr-2 shrink-0" />
            <div className="flex-1 h-full flex items-center gap-[2px] overflow-hidden">
              {waveform?.peaks ? (
                waveform.peaks.map((peak, idx) => (
                  <div
                    key={idx}
                    style={{ height: `${Math.round(peak * 100)}%` }}
                    className="w-1 bg-purple-500/60 rounded-full shrink-0"
                  />
                ))
              ) : (
                <div className="text-[9px] text-zinc-600">Analyzing audio waveform...</div>
              )}
            </div>
          </div>

          {/* Track 4: Subtitles Track */}
          <div className="h-6 relative bg-zinc-900/40 rounded flex items-center px-1 border border-zinc-800/40">
            <SubtitlesIcon className="w-3 h-3 text-zinc-500 mr-2 shrink-0" />
            <div className="flex-1 h-full relative">
              {subtitles.map((sub) => {
                const subLeft = sub.start * pixelsPerSecond;
                const subWidth = Math.max(30, (sub.end - sub.start) * pixelsPerSecond);

                return (
                  <div
                    key={sub.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSubtitleId(sub.id);
                      setCurrentTime(sub.start);
                    }}
                    style={{ left: `${subLeft}px`, width: `${subWidth}px` }}
                    className="absolute top-0.5 bottom-0.5 bg-yellow-500/20 hover:bg-yellow-500/30 border border-yellow-500/40 rounded px-1.5 flex items-center text-[9px] font-medium text-yellow-300 truncate cursor-pointer"
                  >
                    {sub.text}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Keyframe Markers on timeline */}
          {keyframes.map((kf) => (
            <div
              key={kf.id}
              onClick={(e) => {
                e.stopPropagation();
                setCurrentTime(kf.time);
              }}
              style={{ left: `${kf.time * pixelsPerSecond}px` }}
              title={`Crop Keyframe at ${formatTime(kf.time)}`}
              className="absolute top-5 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-amber-400 border border-black shadow cursor-pointer z-10"
            />
          ))}

          {/* The Playhead Scrubber Needle */}
          <div
            style={{ left: `${currentTime * pixelsPerSecond}px` }}
            className="absolute top-0 bottom-0 w-px bg-rose-500 z-30 pointer-events-none"
          >
            {/* Scrubber head diamond handle */}
            <div className="w-3.5 h-4 bg-rose-500 -translate-x-1/2 -top-0.5 rounded-b-sm shadow-md flex items-center justify-center">
              <div className="w-1 h-2 bg-white rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
