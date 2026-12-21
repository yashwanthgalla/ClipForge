import React, { useState } from 'react';
import {
  Sparkles,
  Zap,
  Check,
  ScanFace,
  Clock,
  Flame,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { useCaptionsStore } from '../../store/captionsStore';
import { detectVideoHighlights } from '../../services/ai/highlightService';
import { generateAutoFaceTrackingKeyframes } from '../../services/ai/faceTrackingService';
import { autoTranscribeVideo } from '../../services/ai/transcriptionService';
import { formatTime } from '../../utils/timeUtils';
import { AIHighlight } from '../../types/editor';
import { AutoShortsPanel } from '../editor/AutoShortsPanel';

export const AIHighlightsPanel: React.FC = () => {
  const {
    video,
    aiHighlights,
    setAIHighlights,
    isProcessingAI,
    setIsProcessingAI,
    aiStatusText,
    setCurrentTime,
    crop,
    keyframes,
  } = useEditorStore();

  const {
    activeSegmentId,
    updateSegment,
    addSegment,
  } = useTimelineStore();

  const { setSubtitles } = useCaptionsStore();

  const [scanProgress, setScanProgress] = useState(0);

  const handleScanHighlights = async () => {
    if (!video) return;
    setIsProcessingAI(true, 'Analyzing video frames, scene changes & audio energy...');
    setScanProgress(0);

    try {
      const results = await detectVideoHighlights(
        video.url,
        video.duration,
        (p) => setScanProgress(p)
      );
      setAIHighlights(results);
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleGenerateFaceTracking = async () => {
    if (!video) return;
    setIsProcessingAI(true, 'Detecting subject faces across all timestamps...');
    setScanProgress(0);

    try {
      const generatedKeyframes = await generateAutoFaceTrackingKeyframes(
        video.url,
        video.duration,
        crop,
        video.width,
        video.height,
        (p) => setScanProgress(p)
      );

      // Add generated keyframes to editor store
      generatedKeyframes.forEach((kf) => {
        useEditorStore.getState().addCropKeyframe(kf.time, kf.crop);
      });
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleAutoTranscribe = async () => {
    if (!video) return;
    setIsProcessingAI(true, 'Generating speech captions & word timings...');
    try {
      const subs = await autoTranscribeVideo(video.duration);
      setSubtitles(subs);
    } finally {
      setIsProcessingAI(false);
    }
  };

  const applyHighlightToTimeline = (hl: AIHighlight) => {
    updateSegment(activeSegmentId, {
      name: hl.title,
      start: hl.start,
      end: hl.end,
    });
    setCurrentTime(hl.start);
  };

  const addHighlightAsNewClip = (hl: AIHighlight) => {
    addSegment(hl.start, hl.end, hl.title);
    setCurrentTime(hl.start);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 select-none text-xs text-zinc-300 gap-5">
      {/* 1-Click Auto-Cut Shorts Panel */}
      <AutoShortsPanel />

      {/* Smart Actions Banner */}
      <div className="p-4 rounded-xl bg-gradient-to-tr from-purple-950/60 via-zinc-900 to-indigo-950/60 border border-purple-500/30 flex flex-col gap-3 shadow-lg">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-purple-600/30 border border-purple-500/40 flex items-center justify-center text-purple-300">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-white text-xs">AI Reframing & Detection</h4>
            <p className="text-[10px] text-zinc-400">Automate clipping, reframing and captions</p>
          </div>
        </div>

        {/* Action 1: Auto Face Tracking */}
        <button
          onClick={handleGenerateFaceTracking}
          disabled={isProcessingAI || !video}
          className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium flex items-center justify-between border border-zinc-700 transition disabled:opacity-50"
        >
          <div className="flex items-center gap-2">
            <ScanFace className="w-4 h-4 text-purple-400" />
            <span>Auto Face-Tracking Crop</span>
          </div>
          <span className="text-[10px] text-purple-300 font-mono">
            {keyframes.length > 0 ? `${keyframes.length} Keyframes` : 'Generate'}
          </span>
        </button>

        {/* Action 2: Auto Subtitles */}
        <button
          onClick={handleAutoTranscribe}
          disabled={isProcessingAI || !video}
          className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium flex items-center justify-between border border-zinc-700 transition disabled:opacity-50"
        >
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Auto AI Subtitles</span>
          </div>
          <span className="text-[10px] text-amber-300">Generate</span>
        </button>

        {/* Action 3: Scan Highlights */}
        <button
          onClick={handleScanHighlights}
          disabled={isProcessingAI || !video}
          className="w-full py-2.5 px-3 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center justify-center gap-2 shadow-md shadow-purple-600/30 transition disabled:opacity-50"
        >
          <Flame className="w-4 h-4 text-amber-300" />
          <span>Scan Viral Highlights</span>
        </button>

        {/* Progress indicator */}
        {isProcessingAI && (
          <div className="flex flex-col gap-1.5 pt-2 border-t border-purple-800/40">
            <div className="flex items-center justify-between text-[11px] text-purple-300">
              <span className="truncate pr-2">{aiStatusText}</span>
              <span className="font-mono">{scanProgress}%</span>
            </div>
            <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                style={{ width: `${scanProgress}%` }}
                className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-200"
              />
            </div>
          </div>
        )}
      </div>

      {/* Suggested Highlights List */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white">Suggested Short Clips</span>
          <span className="text-[10px] text-zinc-500">
            {aiHighlights.length} moments detected
          </span>
        </div>

        {aiHighlights.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-zinc-800 text-center text-zinc-500 text-[11px] flex flex-col items-center gap-2">
            <Sparkles className="w-6 h-6 text-zinc-600" />
            <p>Click "Scan Viral Highlights" above to find high-energy segments automatically.</p>
          </div>
        ) : (
          aiHighlights.map((hl) => (
            <div
              key={hl.id}
              className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 hover:border-purple-500/40 transition flex flex-col gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h5 className="font-bold text-white text-xs leading-snug">{hl.title}</h5>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-zinc-400 font-mono">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-zinc-500" />
                      {formatTime(hl.start)} - {formatTime(hl.end)}
                    </span>
                    <span>•</span>
                    <span className="text-purple-400">
                      {(hl.end - hl.start).toFixed(1)}s
                    </span>
                  </div>
                </div>

                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold text-[10px] shrink-0 border border-purple-500/30">
                  {hl.score}% Virality
                </span>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 pt-1 border-t border-zinc-800/80">
                <button
                  onClick={() => applyHighlightToTimeline(hl)}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 font-medium text-[11px] flex items-center justify-center gap-1 transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply to Clip</span>
                </button>
                <button
                  onClick={() => addHighlightAsNewClip(hl)}
                  className="py-1.5 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] flex items-center justify-center gap-1 transition"
                  title="Add as secondary clip segment on timeline"
                >
                  <span>+ New Clip</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
