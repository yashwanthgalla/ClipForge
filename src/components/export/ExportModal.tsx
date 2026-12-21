import React, { useEffect } from 'react';
import {
  X,
  Download,
  Settings,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Film,
  Zap,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useExportStore } from '../../store/exportStore';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { executeExport, triggerDownload } from '../../services/ffmpeg/ffmpegService';
import { ExportFps, ExportQuality, ExportResolution } from '../../types/export';

export const ExportModal: React.FC = () => {
  const {
    isOpen,
    closeExportModal,
    settings,
    setSettings,
    progress,
    requestCancel,
    resetProgress,
  } = useExportStore();

  const { video, aspectRatio } = useEditorStore();
  const { segments, activeSegmentId } = useTimelineStore();

  const activeSegment = segments.find((s) => s.id === activeSegmentId) || segments[0];
  const clipDuration = activeSegment ? activeSegment.end - activeSegment.start : 10;

  // Fire confetti upon 100% completion
  useEffect(() => {
    if (progress.progress === 100 && !progress.error) {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#a855f7', '#ec4899', '#3b82f6', '#10b981'],
        });
      } catch {
        // ignore
      }
    }
  }, [progress.progress, progress.error]);

  if (!isOpen) return null;

  const handleStartExport = () => {
    executeExport();
  };

  const handleClose = () => {
    if (progress.isExporting) {
      requestCancel();
    }
    resetProgress();
    closeExportModal();
  };

  // Rough estimation of output file size (MB) based on bitrate & duration
  const estimatedMb = (
    ((settings.quality === 'high' ? 10 : settings.quality === 'medium' ? 5 : 2.5) *
      clipDuration) /
    8
  ).toFixed(1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm select-none">
      <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="h-14 border-b border-zinc-800 px-6 flex items-center justify-between bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">Export Short Video</h3>
              <p className="text-[11px] text-zinc-400">Browser-rendered MP4 video file</p>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex flex-col gap-5 text-xs text-zinc-300">
          {/* Export Mode / Target */}
          <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Film className="w-4 h-4 text-purple-400" />
              <div>
                <span className="font-semibold text-white block">
                  {settings.exportMode === 'all_clips_separate'
                    ? `All ${segments.length} Clips (Batch Export)`
                    : `Active Clip: ${activeSegment?.name || 'Clip 1'}`}
                </span>
                <span className="text-[11px] text-zinc-400">
                  Duration: {clipDuration.toFixed(1)}s • Aspect Ratio: {aspectRatio}
                </span>
              </div>
            </div>

            {segments.length > 1 && (
              <select
                value={settings.exportMode}
                onChange={(e) =>
                  setSettings({ exportMode: e.target.value as typeof settings.exportMode })
                }
                disabled={progress.isExporting}
                className="bg-zinc-800 border border-zinc-700 text-white rounded-lg px-2 py-1 text-[11px]"
              >
                <option value="active_clip">Active Clip Only</option>
                <option value="all_clips_separate">All Clips Separately</option>
              </select>
            )}
          </div>

          {/* Configuration Settings */}
          <div className="grid grid-cols-2 gap-3">
            {/* Resolution */}
            <div className="flex flex-col gap-1.5">
              <label className="text-zinc-400 font-medium">Output Resolution</label>
              <select
                value={settings.resolution}
                onChange={(e) =>
                  setSettings({ resolution: e.target.value as ExportResolution })
                }
                disabled={progress.isExporting}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-medium focus:border-purple-500"
              >
                <option value="720p">720p HD (Fast & Compact)</option>
                <option value="1080p">1080p Full HD (Recommended)</option>
                <option value="4k">4K Ultra HD (High Quality)</option>
              </select>
            </div>

            {/* Frame Rate */}
            <div className="flex flex-col gap-1.5">
              <label className="text-zinc-400 font-medium">Frame Rate</label>
              <select
                value={settings.fps}
                onChange={(e) =>
                  setSettings({ fps: Number(e.target.value) as ExportFps })
                }
                disabled={progress.isExporting}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-medium focus:border-purple-500"
              >
                <option value={24}>24 FPS (Cinematic)</option>
                <option value={30}>30 FPS (Standard Social)</option>
                <option value={60}>60 FPS (Ultra Smooth)</option>
              </select>
            </div>

            {/* Encoding Quality */}
            <div className="flex flex-col gap-1.5">
              <label className="text-zinc-400 font-medium">Encoding Bitrate</label>
              <select
                value={settings.quality}
                onChange={(e) =>
                  setSettings({ quality: e.target.value as ExportQuality })
                }
                disabled={progress.isExporting}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-medium focus:border-purple-500"
              >
                <option value="high">High Quality (12 Mbps)</option>
                <option value="medium">Balanced (6 Mbps)</option>
                <option value="low">Fast Draft (3 Mbps)</option>
              </select>
            </div>

            {/* Estimated Size */}
            <div className="flex flex-col gap-1.5">
              <label className="text-zinc-400 font-medium">Estimated File Size</label>
              <div className="w-full bg-zinc-900/60 border border-zinc-800/80 rounded-xl px-3 py-2 text-zinc-300 font-mono flex items-center justify-between">
                <span>~{estimatedMb} MB</span>
                <span className="text-[10px] text-zinc-500">MP4</span>
              </div>
            </div>
          </div>

          {/* Subtitles Burn-in Option */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-900/60 border border-zinc-800">
            <div>
              <span className="font-semibold text-white block">Burn Subtitles on Video</span>
              <span className="text-[11px] text-zinc-400">Permanently render styled captions</span>
            </div>
            <button
              onClick={() => setSettings({ burnSubtitles: !settings.burnSubtitles })}
              disabled={progress.isExporting}
              className={`w-9 h-5 rounded-full transition-colors relative ${
                settings.burnSubtitles ? 'bg-purple-600' : 'bg-zinc-800'
              }`}
            >
              <div
                className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform ${
                  settings.burnSubtitles ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Active Rendering Progress Display */}
          {(progress.isExporting || progress.progress > 0) && (
            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-white flex items-center gap-2">
                  {progress.progress === 100 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <div className="w-3.5 h-3.5 border-2 border-purple-400/30 border-t-purple-400 rounded-full animate-spin" />
                  )}
                  {progress.statusText}
                </span>
                <span className="font-mono text-purple-400 font-bold">
                  {Math.round(progress.progress)}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  style={{ width: `${progress.progress}%` }}
                  className="h-full bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-500 transition-all duration-150"
                />
              </div>

              {progress.error && (
                <div className="flex items-center gap-1.5 text-rose-400 text-[11px] mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{progress.error}</span>
                </div>
              )}
            </div>
          )}

          {/* Export Complete Download Card */}
          {progress.downloadUrl && (
            <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-800/60 flex items-center justify-between">
              <div>
                <span className="font-bold text-white block text-xs">Download Ready!</span>
                <span className="text-[11px] text-emerald-300">
                  {progress.downloadFileName || 'clipforge_short.mp4'}
                </span>
              </div>
              <button
                onClick={() =>
                  triggerDownload(progress.downloadUrl!, progress.downloadFileName || 'short.mp4')
                }
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save Video</span>
              </button>
            </div>
          )}

          {/* Batch Export Complete List */}
          {progress.batchDownloads && progress.batchDownloads.length > 0 && (
            <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-zinc-900 border border-zinc-800">
              <span className="font-semibold text-white text-xs flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Batch Export Complete ({progress.batchDownloads.length} Shorts Saved)
              </span>
              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                {progress.batchDownloads.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-zinc-800/60 text-xs">
                    <span className="truncate pr-2 font-mono text-[11px] text-zinc-300">{item.name}</span>
                    <button
                      onClick={() => triggerDownload(item.url, item.name)}
                      className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white font-medium text-[10px] flex items-center gap-1 shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="h-16 border-t border-zinc-800 px-6 flex items-center justify-between bg-zinc-900/60">
          <button
            onClick={handleClose}
            className="px-4 py-2 rounded-xl text-zinc-400 hover:text-white transition"
          >
            {progress.isExporting ? 'Cancel' : 'Close'}
          </button>

          {!progress.isExporting && progress.progress !== 100 && (
            <button
              onClick={handleStartExport}
              disabled={!video}
              className="px-5 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-600/30 flex items-center gap-2 transition active:scale-95 disabled:opacity-50"
            >
              <Zap className="w-4 h-4 fill-white" />
              <span>
                {settings.exportMode === 'all_clips_separate' && segments.length > 1
                  ? `Batch Export All (${segments.length}) Shorts`
                  : 'Render & Download Short'}
              </span>
            </button>
          )}

          {progress.isExporting && (
            <button
              onClick={requestCancel}
              className="px-4 py-2 rounded-xl bg-rose-950/60 text-rose-300 border border-rose-800 text-xs font-semibold hover:bg-rose-900/60 transition"
            >
              Cancel Rendering
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
