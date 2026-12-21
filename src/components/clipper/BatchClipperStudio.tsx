import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Scissors,
  Sparkles,
  Download,
  Play,
  Pause,
  Type,
  Layers,
  Square,
  Smartphone,
  Check,
  Film,
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Zap,
  Clock,
  CheckCircle2,
  ListFilter,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useExportStore } from '../../store/exportStore';
import { PortraitPreview } from '../editor/PortraitPreview';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';
import { AspectRatioType, BackgroundMode } from '../../types/video';
import { AVAILABLE_FONTS } from '../text/TextOverlayEditor';
import { formatTime, formatTimeLong } from '../../utils/timeUtils';
import { executeExport } from '../../services/ffmpeg/ffmpegService';
import { normalizeSignedAngle } from '../../utils/videoTransform';

export const BatchClipperStudio: React.FC = () => {
  const {
    video,
    aspectRatio,
    setAspectRatio,
    effects,
    setEffects,
    currentTime,
    setCurrentTime,
    isPlaying,
    setIsPlaying,
    textOverlays,
    addTextOverlay,
    updateTextOverlay,
    removeTextOverlay,
    resetEditor,
  } = useEditorStore();

  const { segments, setSegments, activeSegmentId, setActiveSegmentId } = useTimelineStore();
  const { openExportModal, setSettings } = useExportStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);

  // Text Overlay State
  const [includeText, setIncludeText] = useState(true);
  const [headlineText, setHeadlineText] = useState('🔥 MUST WATCH');
  const [selectedFont, setSelectedFont] = useState(AVAILABLE_FONTS[0].id);
  const [textPosition, setTextPosition] = useState<'top' | 'middle' | 'bottom'>('top');
  const [textColor, setTextColor] = useState('#ffffff');
  const [textBg, setTextBg] = useState('rgba(0, 0, 0, 0.75)');
  const [autoNumberParts, setAutoNumberParts] = useState(true);

  // Range and Pagination State for Long Videos (up to 3 hours = 360 shorts!)
  const [page, setPage] = useState(0);
  const pageSize = 12; // 12 shorts per page for smooth UI rendering
  const [exportScope, setExportScope] = useState<'all' | 'first_10' | 'custom_range'>('all');
  const [customRangeStart, setCustomRangeStart] = useState(1);
  const [customRangeEnd, setCustomRangeEnd] = useState(10);

  const duration = video?.duration || 10;

  // 1. Automatically segment the COMPLETE video into 30-second shorts at once!
  useEffect(() => {
    if (!video || !duration) return;

    const segmentDuration = 30; // 30 seconds each
    const totalCount = Math.max(1, Math.ceil(duration / segmentDuration));
    const newSegments = [];
    const colors = ['#8b5cf6', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#06b6d4'];

    for (let i = 0; i < totalCount; i++) {
      const start = Number((i * segmentDuration).toFixed(1));
      const end = Number(Math.min(duration, (i + 1) * segmentDuration).toFixed(1));
      // Only merge if less than 1.5 seconds remaining at the very end
      if (end - start < 1.5 && i > 0) {
        newSegments[newSegments.length - 1].end = duration;
        continue;
      }
      newSegments.push({
        id: `short_30s_${i + 1}`,
        name: `Short ${i + 1} (Part ${i + 1})`,
        start,
        end,
        color: colors[i % colors.length],
      });
    }

    setSegments(newSegments);
    setCustomRangeEnd(Math.min(10, newSegments.length));
    if (newSegments.length > 0) {
      setActiveSegmentId(newSegments[0].id);
      setCurrentTime(newSegments[0].start);
    }
  }, [video, duration, setSegments, setActiveSegmentId, setCurrentTime]);

  // 2. Synchronize Text Overlay with Editor Store
  useEffect(() => {
    if (!includeText || !headlineText.trim()) {
      if (textOverlays.length > 0) {
        textOverlays.forEach((t) => removeTextOverlay(t.id));
      }
      return;
    }

    const yPos = textPosition === 'top' ? 18 : textPosition === 'middle' ? 50 : 82;
    const activeIndex = segments.findIndex((s) => s.id === activeSegmentId);
    const partNum = activeIndex >= 0 ? activeIndex + 1 : 1;
    const displayText = autoNumberParts ? `${headlineText} • PART ${partNum}` : headlineText;

    if (textOverlays.length > 0) {
      updateTextOverlay(textOverlays[0].id, {
        text: displayText,
        fontFamily: selectedFont,
        y: yPos,
        color: textColor,
        backgroundColor: textBg,
        startTime: 0,
        endTime: duration,
      });
    } else {
      addTextOverlay({
        text: displayText,
        fontFamily: selectedFont,
        y: yPos,
        fontSize: 32,
        fontWeight: '800',
        color: textColor,
        backgroundColor: textBg,
        padding: 10,
        borderRadius: 10,
        startTime: 0,
        endTime: duration,
      });
    }
  }, [
    includeText,
    headlineText,
    selectedFont,
    textPosition,
    textColor,
    textBg,
    autoNumberParts,
    activeSegmentId,
    segments,
    duration,
  ]);

  const activeSegment = segments.find((s) => s.id === activeSegmentId) || segments[0];

  // Playback handlers
  const handlePlayPause = () => {
    const v = videoElement;
    if (!v) return;
    if (isPlaying) {
      v.pause();
      setIsPlaying(false);
    } else {
      if (v.currentTime < activeSegment.start || v.currentTime >= activeSegment.end) {
        v.currentTime = activeSegment.start;
      }
      v.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleSelectShort = (id: string, start: number) => {
    setActiveSegmentId(id);
    setCurrentTime(start);
    if (videoElement) {
      videoElement.currentTime = start;
    }
  };

  const handleStartBatchExport = () => {
    // Filter segments if user selected a custom scope or subset
    let exportSegments = segments;
    if (exportScope === 'first_10') {
      exportSegments = segments.slice(0, 10);
    } else if (exportScope === 'custom_range') {
      const sIdx = Math.max(0, customRangeStart - 1);
      const eIdx = Math.min(segments.length, customRangeEnd);
      exportSegments = segments.slice(sIdx, eIdx);
    }

    // Set segments in store
    setSegments(exportSegments);

    setSettings({
      aspectRatio,
      exportMode: 'all_clips_separate',
    });
    openExportModal();
    executeExport();
  };

  // Pagination for the shorts strip
  const totalPages = Math.ceil(segments.length / pageSize);
  const currentShortsSlice = useMemo(() => {
    return segments.slice(page * pageSize, (page + 1) * pageSize);
  }, [segments, page, pageSize]);

  const aspectRatios: { id: AspectRatioType; label: string; desc: string }[] = [
    { id: '9:16', label: '9:16 Shorts', desc: 'TikTok / Reels / Shorts' },
    { id: '1:1', label: '1:1 Square', desc: 'Instagram Feed' },
    { id: '4:5', label: '4:5 Portrait', desc: 'Instagram Portrait' },
    { id: '16:9', label: '16:9 Wide', desc: 'YouTube Landscape' },
  ];

  const frameStyles: { id: BackgroundMode; label: string }[] = [
    { id: 'blur', label: 'Blurred Fill (Viral)' },
    { id: 'black', label: 'Cinematic Black' },
    { id: 'color', label: 'Brand Color' },
  ];

  const colorFilters = [
    { id: 'none', label: 'Normal' },
    { id: 'vibrant', label: 'Vibrant' },
    { id: 'cinema', label: 'Cinematic' },
    { id: 'moody', label: 'Moody' },
    { id: 'warm', label: 'Warm' },
    { id: 'bw', label: 'B&W' },
  ];

  if (!video) return null;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-zinc-950 select-none">
      {/* Top Header */}
      <header className="h-14 bg-zinc-950 border-b border-zinc-800 px-6 flex items-center justify-between z-30 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
            <Scissors className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="font-bold text-sm text-white flex items-center gap-2">
              ClipForge
              <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                3-Hour Scalable Batch Clipper
              </span>
            </span>
          </div>

          <div className="hidden xl:flex items-center gap-2 ml-3 pl-3 border-l border-zinc-800 text-xs text-zinc-400">
            <span className="max-w-[180px] truncate text-zinc-300 font-medium">{video.name}</span>
            <span>•</span>
            <span className="font-mono text-purple-300 font-semibold">{formatTimeLong(duration)} Total</span>
            <span>•</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold font-mono">
              {segments.length} Shorts Created (30s each)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={video.url}
            download={video.name}
            aria-label="Save source"
            title="Download the full video without edits"
            className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white py-1.5"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Save source</span>
          </a>
          <button
            onClick={resetEditor}
            className="text-xs text-zinc-400 hover:text-white px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 transition"
          >
            Change Video
          </button>

          <button
            onClick={handleStartBatchExport}
            className="flex items-center gap-2 px-5 py-2 rounded-xl font-bold text-xs bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-lg shadow-purple-600/30 transition active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>
              {exportScope === 'all'
                ? `Batch Export All ${segments.length} Shorts`
                : exportScope === 'first_10'
                ? `Export First 10 Shorts`
                : `Export Shorts ${customRangeStart} to ${customRangeEnd}`}
            </span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-hidden p-4 gap-5">
        {/* Left Column: Live Short Preview & Paginated Switcher */}
        <div className="flex-1 flex flex-col rounded-2xl bg-zinc-900/60 border border-zinc-800 overflow-hidden shadow-2xl relative min-w-0">
          {/* Header Bar */}
          <div className="h-11 bg-zinc-900/90 border-b border-zinc-800 px-4 flex items-center justify-between text-xs shrink-0">
            <span className="font-semibold text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-purple-400" />
              <span>Previewing:</span>
              <span className="text-purple-300 font-bold">{activeSegment?.name}</span>
            </span>
            <span className="text-zinc-400 font-mono text-[11px]">
              {formatTimeLong(currentTime)} / {formatTimeLong(activeSegment ? activeSegment.end : 30)}
            </span>
          </div>

          {/* Portrait Canvas View */}
          <div className="flex-1 relative flex items-center justify-center p-3 overflow-hidden bg-black/90">
            {/* Hidden Video Source Element for Canvas */}
            <video
              ref={(node) => {
                videoRef.current = node;
                if (node && node !== videoElement) setVideoElement(node);
              }}
              src={video.url}
              playsInline
              preload="auto"
              muted
              onLoadedData={() => {
                if (videoRef.current && videoRef.current.currentTime === 0) {
                  videoRef.current.currentTime = 0.001;
                }
              }}
              onTimeUpdate={() => {
                if (videoRef.current) {
                  setCurrentTime(videoRef.current.currentTime);
                  if (activeSegment && videoRef.current.currentTime >= activeSegment.end) {
                    videoRef.current.currentTime = activeSegment.start;
                  }
                }
              }}
              className="hidden"
            />

            <PortraitPreview videoElement={videoElement} />

            {/* Play/Pause Button */}
            <button
              onClick={handlePlayPause}
              className="absolute bottom-6 w-12 h-12 rounded-full bg-purple-600/90 hover:bg-purple-500 text-white flex items-center justify-center shadow-xl shadow-purple-600/40 transition transform active:scale-90"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-white" />
              ) : (
                <Play className="w-5 h-5 fill-white ml-0.5" />
              )}
            </button>
          </div>

          {/* 30-Second Shorts Switcher Strip (Paginated for smooth UI on 3h videos) */}
          <div className="h-16 bg-zinc-950 border-t border-zinc-800 px-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto py-1">
              {currentShortsSlice.map((seg) => {
                const isActive = seg.id === activeSegmentId;
                const matchIndex = segments.findIndex((s) => s.id === seg.id);
                return (
                  <button
                    key={seg.id}
                    onClick={() => handleSelectShort(seg.id, seg.start)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition flex items-center gap-1.5 border ${
                      isActive
                        ? 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-600/25'
                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-800'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Part {matchIndex + 1}</span>
                    <span className="text-[10px] font-mono opacity-70">
                      ({formatTime(seg.start)})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pagination controls for long videos */}
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5 pl-3 border-l border-zinc-800 shrink-0 text-xs">
                <button
                  onClick={() => setPage(Math.max(0, page - 1))}
                  disabled={page === 0}
                  className="p-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono text-zinc-400">
                  {page + 1}/{totalPages}
                </span>
                <button
                  onClick={() => setPage(Math.min(totalPages - 1, page + 1))}
                  disabled={page === totalPages - 1}
                  className="p-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Settings, Text & Batch Queue Card */}
        <div className="w-[420px] lg:w-[460px] flex flex-col rounded-2xl bg-zinc-900/60 border border-zinc-800 overflow-y-auto p-5 gap-5 shadow-2xl shrink-0 text-xs text-zinc-300">
          <div>
            <h3 className="font-bold text-white text-sm">30s Shorts Batch Settings</h3>
            <p className="text-[11px] text-zinc-400">
              Cuts the complete {formatTimeLong(duration)} video into {segments.length} shorts of 30 seconds each.
            </p>
          </div>

          {/* Section 1: Aspect Ratio */}
          <div className="flex flex-col gap-2">
            <label className="font-semibold text-white flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-purple-400" />
              1. Aspect Ratio
            </label>
            <div className="grid grid-cols-2 gap-2">
              {aspectRatios.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setAspectRatio(item.id)}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    aspectRatio === item.id
                      ? 'border-purple-500 bg-purple-500/15 text-white font-bold shadow-sm'
                      : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-400'
                  }`}
                >
                  <div className="text-xs">{item.label}</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Section 2: Frame Styling & Color Filter */}
          <div className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
            <label className="font-semibold text-white flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              2. Frame Style & Filter
            </label>

            <div className="grid grid-cols-3 gap-2">
              {frameStyles.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setEffects({ backgroundMode: item.id })}
                  className={`py-2 px-1.5 rounded-lg border text-center transition ${
                    effects.backgroundMode === item.id
                      ? 'border-purple-500 bg-purple-500/20 text-white font-bold'
                      : 'border-zinc-800 bg-zinc-800/40 text-zinc-400 hover:text-white'
                  }`}
                >
                  <span className="text-[11px] block">{item.label}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-zinc-800">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-zinc-400">Rotation & Direction:</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-purple-300">{effects.rotation || 0}°</span>
                  {(effects.rotation !== 0 || effects.flipHorizontal || effects.flipVertical) && (
                    <button
                      type="button"
                      onClick={() =>
                        setEffects({ rotation: 0, flipHorizontal: false, flipVertical: false })
                      }
                      className="text-[10px] text-zinc-400 hover:text-white underline underline-offset-2 transition"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setEffects({ rotation: normalizeSignedAngle((effects.rotation || 0) - 90) })
                  }
                  title="Rotate 90° left"
                  className="py-1.5 px-1 rounded-md border border-zinc-800 bg-zinc-800/60 hover:bg-zinc-700 text-zinc-300 hover:text-white text-[10px] font-medium flex items-center justify-center gap-1 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEffects({ rotation: normalizeSignedAngle((effects.rotation || 0) + 90) })
                  }
                  title="Rotate 90° right"
                  className="py-1.5 px-1 rounded-md border border-zinc-800 bg-zinc-800/60 hover:bg-zinc-700 text-zinc-300 hover:text-white text-[10px] font-medium flex items-center justify-center gap-1 transition"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>+90°</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEffects({ rotation: effects.rotation === 180 ? 0 : 180 })
                  }
                  title="Rotate 180° (upside down)"
                  className={`py-1.5 px-1 rounded-md border text-[10px] font-medium transition ${
                    Math.abs(effects.rotation || 0) === 180
                      ? 'border-purple-500 bg-purple-600 text-white'
                      : 'border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:text-white hover:bg-zinc-700'
                  }`}
                >
                  180°
                </button>
                <button
                  type="button"
                  onClick={() => setEffects({ rotation: 0 })}
                  title="Reset angle to 0°"
                  className={`py-1.5 px-1 rounded-md border text-[10px] font-medium transition ${
                    (effects.rotation || 0) === 0
                      ? 'border-purple-500 bg-purple-500/20 text-white'
                      : 'border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:text-white hover:bg-zinc-700'
                  }`}
                >
                  0°
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEffects({ flipHorizontal: !effects.flipHorizontal })}
                  className={`py-1.5 px-2 rounded-md border text-[10px] font-medium flex items-center justify-center gap-1.5 transition ${
                    effects.flipHorizontal
                      ? 'border-purple-500 bg-purple-600 text-white'
                      : 'border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:text-white hover:bg-zinc-700'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>Flip Horizontal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEffects({ flipVertical: !effects.flipVertical })}
                  className={`py-1.5 px-2 rounded-md border text-[10px] font-medium flex items-center justify-center gap-1.5 transition ${
                    effects.flipVertical
                      ? 'border-purple-500 bg-purple-600 text-white'
                      : 'border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:text-white hover:bg-zinc-700'
                  }`}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  <span>Flip Vertical</span>
                </button>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-[10px] text-zinc-500 w-7">-180°</span>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  aria-label="Custom video rotation angle"
                  value={effects.rotation || 0}
                  onChange={(e) => setEffects({ rotation: Number(e.target.value) })}
                  className="flex-1 h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
                />
                <span className="text-[10px] text-zinc-500 w-7 text-right">180°</span>
              </div>
            </div>

            <div className="flex flex-col gap-1 pt-2 border-t border-zinc-800">
              <span className="text-[10px] text-zinc-400">Color Grading:</span>
              <div className="grid grid-cols-3 gap-1.5">
                {colorFilters.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setEffects({ filterPreset: f.id })}
                    className={`py-1 px-2 rounded-md border text-[10px] font-medium transition ${
                      effects.filterPreset === f.id
                        ? 'border-purple-500 bg-purple-600 text-white'
                        : 'border-zinc-800 bg-zinc-800/60 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section 3: Add Text & Font Hook */}
          <div className="flex flex-col gap-3 p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-white flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-pink-400" />
                3. Text Hook Overlay
              </label>
              <button
                onClick={() => setIncludeText(!includeText)}
                className={`w-9 h-5 rounded-full transition-colors relative ${
                  includeText ? 'bg-purple-600' : 'bg-zinc-800'
                }`}
              >
                <div
                  className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform ${
                    includeText ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {includeText && (
              <div className="flex flex-col gap-2.5 pt-1">
                <div>
                  <label className="text-[10px] text-zinc-400 block mb-1">Text Overlay</label>
                  <input
                    type="text"
                    value={headlineText}
                    onChange={(e) => setHeadlineText(e.target.value)}
                    placeholder="e.g. MUST WATCH or Key Takeaway"
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-white text-xs font-semibold focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="flex items-center justify-between py-1 border-b border-zinc-800 text-[11px]">
                  <span className="text-zinc-300">Auto-Number Parts (Part 1, Part 2...)</span>
                  <input
                    type="checkbox"
                    checked={autoNumberParts}
                    onChange={(e) => setAutoNumberParts(e.target.checked)}
                    className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-zinc-400">Font Style</label>
                  <select
                    value={selectedFont}
                    onChange={(e) => setSelectedFont(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white font-medium"
                  >
                    {AVAILABLE_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-[10px]">
                  <div>
                    <label className="text-zinc-400 block mb-1">Position</label>
                    <select
                      value={textPosition}
                      onChange={(e) =>
                        setTextPosition(e.target.value as typeof textPosition)
                      }
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-white"
                    >
                      <option value="top">Top Header</option>
                      <option value="middle">Center Screen</option>
                      <option value="bottom">Bottom Area</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-zinc-400 block mb-1">Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        className="w-7 h-7 rounded border border-zinc-700 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-zinc-300">{textColor}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 4: Export Scope (Handle 3-hour long videos smoothly!) */}
          <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
            <label className="font-semibold text-white flex items-center gap-1.5">
              <ListFilter className="w-3.5 h-3.5 text-purple-400" />
              4. Export Scope
            </label>

            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="scope"
                  checked={exportScope === 'all'}
                  onChange={() => setExportScope('all')}
                  className="accent-purple-600"
                />
                <span className="text-white font-medium">
                  Export Complete Video ({segments.length} Shorts)
                </span>
              </label>

              {segments.length > 10 && (
                <>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="scope"
                      checked={exportScope === 'first_10'}
                      onChange={() => setExportScope('first_10')}
                      className="accent-purple-600"
                    />
                    <span className="text-zinc-300">
                      Export First 10 Shorts (Fast Batch)
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="scope"
                      checked={exportScope === 'custom_range'}
                      onChange={() => setExportScope('custom_range')}
                      className="accent-purple-600"
                    />
                    <span className="text-zinc-300">Export Specific Range:</span>
                  </label>

                  {exportScope === 'custom_range' && (
                    <div className="flex items-center gap-2 pl-5 pt-1">
                      <span>Short</span>
                      <input
                        type="number"
                        min="1"
                        max={segments.length}
                        value={customRangeStart}
                        onChange={(e) => setCustomRangeStart(Number(e.target.value))}
                        className="w-16 bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-white font-mono"
                      />
                      <span>to</span>
                      <input
                        type="number"
                        min={customRangeStart}
                        max={segments.length}
                        value={customRangeEnd}
                        onChange={(e) => setCustomRangeEnd(Number(e.target.value))}
                        className="w-16 bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-white font-mono"
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Section 5: The Big 1-Click Batch Export Button */}
          <button
            onClick={handleStartBatchExport}
            className="w-full py-3.5 rounded-xl font-bold text-sm bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-xl shadow-purple-600/30 flex items-center justify-center gap-2.5 transition transform active:scale-95"
          >
            <Download className="w-5 h-5 fill-white" />
            <span>
              {exportScope === 'all'
                ? `Start Batch Export (${segments.length} Shorts)`
                : exportScope === 'first_10'
                ? 'Export First 10 Shorts'
                : `Export Shorts ${customRangeStart} - ${customRangeEnd}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
