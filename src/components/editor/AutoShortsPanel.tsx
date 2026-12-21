import React, { useState } from 'react';
import {
  Scissors,
  Sparkles,
  Smartphone,
  Square,
  Layers,
  Zap,
  Check,
  Download,
  Film,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useExportStore } from '../../store/exportStore';
import { AspectRatioType, BackgroundMode } from '../../types/video';

export const AutoShortsPanel: React.FC = () => {
  const { video, setAspectRatio, setEffects, centerCrop, aspectRatio, effects } =
    useEditorStore();
  const { setSegments, setActiveSegmentId, segments } = useTimelineStore();
  const { openExportModal, setSettings } = useExportStore();

  const [clipCount, setClipCount] = useState<number>(3);
  const [targetDuration, setTargetDuration] = useState<'15s' | '30s' | 'auto'>('auto');
  const [selectedFrameType, setSelectedFrameType] = useState<BackgroundMode>('blur');
  const [isSuccess, setIsSuccess] = useState(false);

  if (!video) return null;

  const duration = video.duration || 10;

  const handleGenerateShorts = () => {
    // 1. Update framing and aspect ratio
    setEffects({ backgroundMode: selectedFrameType });
    centerCrop();

    // 2. Compute segment intervals
    const count = Math.min(clipCount, Math.max(1, Math.floor(duration / 3)));
    const segDuration =
      targetDuration === '15s'
        ? Math.min(15, duration / count)
        : targetDuration === '30s'
        ? Math.min(30, duration / count)
        : Math.min(20, duration / count);

    const newSegments = [];
    const colors = ['#8b5cf6', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#06b6d4'];

    for (let i = 0; i < count; i++) {
      const start = Number((i * (duration / count)).toFixed(1));
      const end = Number(Math.min(duration, start + segDuration).toFixed(1));
      newSegments.push({
        id: `seg_auto_${i + 1}`,
        name: `Short ${i + 1} (${start}s - ${end}s)`,
        start,
        end,
        color: colors[i % colors.length],
      });
    }

    setSegments(newSegments);
    setActiveSegmentId(newSegments[0].id);

    // Pre-configure batch export
    setSettings({
      aspectRatio,
      exportMode: 'all_clips_separate',
    });

    setIsSuccess(true);
    setTimeout(() => setIsSuccess(false), 3000);
  };

  const handleBatchExportDirectly = () => {
    handleGenerateShorts();
    openExportModal();
  };

  return (
    <div className="p-4 rounded-2xl bg-zinc-900/80 border border-zinc-800 shadow-xl flex flex-col gap-4 text-xs text-zinc-300">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white">
            <Zap className="w-4 h-4 fill-white" />
          </div>
          <div>
            <h4 className="font-bold text-white text-xs">1-Click Auto-Cut Shorts</h4>
            <p className="text-[10px] text-zinc-400">Slice long video into batch shorts</p>
          </div>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono font-bold">
          {segments.length} Shorts
        </span>
      </div>

      {/* Frame Framing Type Selection */}
      <div className="flex flex-col gap-1.5">
        <label className="text-[11px] font-medium text-zinc-400">Frame Layout & Style</label>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => setSelectedFrameType('blur')}
            className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
              selectedFrameType === 'blur'
                ? 'border-purple-500 bg-purple-500/10 text-white font-bold'
                : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-400'
            }`}
          >
            <Layers className="w-4 h-4 text-purple-400" />
            <span className="text-[10px]">Blurred Fill</span>
          </button>

          <button
            onClick={() => setSelectedFrameType('black')}
            className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
              selectedFrameType === 'black'
                ? 'border-purple-500 bg-purple-500/10 text-white font-bold'
                : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-400'
            }`}
          >
            <Square className="w-4 h-4 text-zinc-300" />
            <span className="text-[10px]">Cinematic Black</span>
          </button>

          <button
            onClick={() => setSelectedFrameType('color')}
            className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
              selectedFrameType === 'color'
                ? 'border-purple-500 bg-purple-500/10 text-white font-bold'
                : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-400'
            }`}
          >
            <Smartphone className="w-4 h-4 text-pink-400" />
            <span className="text-[10px]">Brand Color</span>
          </button>
        </div>
      </div>

      {/* Number of Shorts to Generate */}
      <div className="flex flex-col gap-1.5">
        <label className="text-[11px] font-medium text-zinc-400">Number of Shorts</label>
        <div className="grid grid-cols-3 gap-2">
          {[2, 3, 5].map((cnt) => (
            <button
              key={cnt}
              onClick={() => setClipCount(cnt)}
              className={`py-1.5 rounded-lg border text-xs font-semibold transition ${
                clipCount === cnt
                  ? 'bg-purple-600 text-white border-purple-500 shadow-sm'
                  : 'bg-zinc-800/80 text-zinc-400 border-zinc-700/80 hover:text-white'
              }`}
            >
              {cnt} Shorts
            </button>
          ))}
        </div>
      </div>

      {/* Target Duration Selection */}
      <div className="flex flex-col gap-1.5">
        <label className="text-[11px] font-medium text-zinc-400">Target Duration per Short</label>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: '15s', label: '15s (Viral Hook)' },
            { id: '30s', label: '30s (Standard)' },
            { id: 'auto', label: 'Smart Climax' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTargetDuration(item.id as typeof targetDuration)}
              className={`py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                targetDuration === item.id
                  ? 'bg-purple-600 text-white border-purple-500 shadow-sm'
                  : 'bg-zinc-800/80 text-zinc-400 border-zinc-700/80 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col gap-2 pt-2 border-t border-zinc-800">
        <button
          onClick={handleGenerateShorts}
          className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-purple-600/25 transition active:scale-95"
        >
          {isSuccess ? (
            <>
              <Check className="w-4 h-4 text-emerald-300" />
              <span>{clipCount} Shorts Created on Timeline!</span>
            </>
          ) : (
            <>
              <Scissors className="w-4 h-4" />
              <span>Auto-Cut into {clipCount} Shorts</span>
            </>
          )}
        </button>

        <button
          onClick={handleBatchExportDirectly}
          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition active:scale-95"
        >
          <Download className="w-4 h-4" />
          <span>Batch Export All Shorts (1-Click)</span>
        </button>
      </div>
    </div>
  );
};
