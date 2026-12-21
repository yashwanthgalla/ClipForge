import React from 'react';
import {
  Undo2,
  Redo2,
  RotateCcw,
  Download,
  Sparkles,
  Smartphone,
  Grid3X3,
  Columns,
  Square,
  Scissors,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useExportStore } from '../../store/exportStore';
import { AspectRatioType } from '../../types/video';
import { SafeZoneType } from '../../types/editor';
import { formatBytes } from '../../utils/memoryUtils';

export const Header: React.FC = () => {
  const {
    video,
    undo,
    redo,
    canUndo,
    canRedo,
    resetEditor,
    aspectRatio,
    setAspectRatio,
    previewMode,
    setPreviewMode,
    safeZone,
    setSafeZone,
  } = useEditorStore();

  const { openExportModal, progress } = useExportStore();

  const aspectRatios: { id: AspectRatioType; label: string }[] = [
    { id: '9:16', label: '9:16 Shorts' },
    { id: '1:1', label: '1:1 Square' },
    { id: '4:5', label: '4:5 Portrait' },
    { id: '16:9', label: '16:9 Wide' },
  ];

  const safeZones: { id: SafeZoneType; label: string }[] = [
    { id: 'tiktok', label: 'TikTok' },
    { id: 'reels', label: 'Reels' },
    { id: 'shorts', label: 'Shorts' },
    { id: 'none', label: 'Off' },
  ];

  return (
    <header className="h-14 bg-zinc-950/95 border-b border-zinc-800/80 px-4 flex items-center justify-between z-30 select-none backdrop-blur shrink-0">
      {/* Left: Brand & File Info */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 group cursor-pointer" onClick={() => !video && resetEditor()}>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 via-indigo-600 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="font-bold text-base tracking-tight text-white flex items-center gap-1.5">
              ClipForge
              <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30">
                AI Clipper
              </span>
            </span>
          </div>
        </div>

        {video && (
          <div className="hidden lg:flex items-center gap-2 ml-4 pl-4 border-l border-zinc-800">
            <span className="text-xs font-medium text-zinc-300 max-w-[180px] truncate" title={video.name}>
              {video.name}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-400 font-mono">
              {video.width}×{video.height}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-400 font-mono">
              {formatBytes(video.size)}
            </span>
          </div>
        )}
      </div>

      {/* Center: Quick Controls (Aspect Ratio, View Mode, Safe Zones) */}
      {video && (
        <div className="flex items-center gap-2.5">
          {/* Quick Auto-Cut Button */}
          <button
            onClick={() => useEditorStore.getState().setActiveTool('ai-clips')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600/30 to-pink-600/30 hover:from-purple-600/40 hover:to-pink-600/40 border border-purple-500/40 text-purple-200 text-xs font-bold transition shadow-sm"
          >
            <Scissors className="w-3.5 h-3.5 text-purple-400" />
            <span>Auto-Cut Shorts</span>
          </button>

          {/* Aspect Ratio Selector */}
          <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
            {aspectRatios.map((item) => (
              <button
                key={item.id}
                onClick={() => setAspectRatio(item.id)}
                className={`text-xs px-2.5 py-1 rounded-md font-medium transition-all ${
                  aspectRatio === item.id
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* View Mode Toggle */}
          <div className="hidden md:flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
            <button
              onClick={() => setPreviewMode('split')}
              title="Split View (Frame Selector & Result)"
              className={`p-1.5 rounded-md transition-all ${
                previewMode === 'split' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPreviewMode('portrait')}
              title="Portrait Preview Only"
              className={`p-1.5 rounded-md transition-all ${
                previewMode === 'portrait' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPreviewMode('original')}
              title="Original Frame Selector Only"
              className={`p-1.5 rounded-md transition-all ${
                previewMode === 'original' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Safe Zones */}
          <div className="hidden xl:flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-400">
            <Grid3X3 className="w-3.5 h-3.5 text-zinc-500" />
            <span className="text-[11px] font-medium text-zinc-400">Guide:</span>
            {safeZones.map((sz) => (
              <button
                key={sz.id}
                onClick={() => setSafeZone(sz.id)}
                className={`text-[11px] px-1.5 py-0.5 rounded ${
                  safeZone === sz.id ? 'bg-purple-950 text-purple-300 font-medium border border-purple-800/60' : 'hover:text-zinc-200'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Right: History, Reset, Export Button */}
      <div className="flex items-center gap-2">
        {video && (
          <>
            <button
              onClick={undo}
              disabled={!canUndo()}
              title="Undo (Ctrl+Z)"
              className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-40 disabled:hover:text-zinc-400 transition"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={redo}
              disabled={!canRedo()}
              title="Redo (Ctrl+Y)"
              className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-40 disabled:hover:text-zinc-400 transition"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              onClick={resetEditor}
              title="Reset Video"
              className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-rose-400 transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </>
        )}

        <button
          onClick={openExportModal}
          disabled={!video}
          className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-xs tracking-wide bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-600/30 transition disabled:opacity-40 disabled:pointer-events-none active:scale-95"
        >
          {progress.isExporting ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Exporting {Math.round(progress.progress)}%</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>Export Short</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
