import React from 'react';
import { useEditorStore } from '../../store/editorStore';
import { CaptionEditor } from '../captions/CaptionEditor';
import { AudioEditor } from '../audio/AudioEditor';
import { VisualEffectsPanel } from '../effects/VisualEffectsPanel';
import { FilterPresets } from '../effects/FilterPresets';
import { TextOverlayEditor } from '../text/TextOverlayEditor';
import { AIHighlightsPanel } from '../ai/AIHighlightsPanel';
import {
  FileVideo,
  Sparkles,
  Subtitles,
  Volume2,
  Type,
  Wand2,
  SlidersHorizontal,
  Info,
} from 'lucide-react';
import { formatBytes } from '../../utils/memoryUtils';
import { formatTime } from '../../utils/timeUtils';

export const PropertiesPanel: React.FC = () => {
  const { activeTool, video, resetEditor } = useEditorStore();

  const toolTitles: Record<string, { title: string; subtitle: string; icon: React.ElementType }> = {
    media: { title: 'Media & File', subtitle: 'Inspect source video properties', icon: FileVideo },
    'ai-clips': { title: 'AI Highlights', subtitle: 'Auto-detect viral moments & scenes', icon: Sparkles },
    captions: { title: 'Subtitle Styles', subtitle: 'Customize animated captions & text', icon: Subtitles },
    audio: { title: 'Audio Control', subtitle: 'Volume mixing and music', icon: Volume2 },
    text: { title: 'Text Overlays', subtitle: 'Watermarks, titles & callouts', icon: Type },
    effects: { title: 'Visual Effects', subtitle: 'Background mode & adjustments', icon: Wand2 },
    filters: { title: 'Color Filters', subtitle: 'Cinematic grading & tone curves', icon: SlidersHorizontal },
  };

  const currentTool = toolTitles[activeTool] || toolTitles.media;
  const ToolIcon = currentTool.icon;

  return (
    <aside className="w-80 bg-zinc-950 border-l border-zinc-800/80 flex flex-col h-full select-none shrink-0 z-20">
      {/* Panel Header */}
      <div className="h-12 border-b border-zinc-800/80 px-4 flex items-center gap-2.5 shrink-0 bg-zinc-950">
        <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
          <ToolIcon className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-xs font-bold text-white tracking-tight">{currentTool.title}</h3>
          <p className="text-[10px] text-zinc-500">{currentTool.subtitle}</p>
        </div>
      </div>

      {/* Panel Content based on Active Tool */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activeTool === 'media' && (
          <div className="p-4 flex flex-col gap-4 text-xs text-zinc-300 overflow-y-auto">
            {video ? (
              <>
                <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 flex flex-col gap-3">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-purple-400" />
                    Video Specifications
                  </span>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-zinc-800/50 p-2 rounded-lg">
                      <span className="text-zinc-500 block">Resolution</span>
                      <span className="font-mono font-medium text-white">
                        {video.width} × {video.height}
                      </span>
                    </div>

                    <div className="bg-zinc-800/50 p-2 rounded-lg">
                      <span className="text-zinc-500 block">Duration</span>
                      <span className="font-mono font-medium text-white">
                        {formatTime(video.duration)} ({video.duration.toFixed(1)}s)
                      </span>
                    </div>

                    <div className="bg-zinc-800/50 p-2 rounded-lg">
                      <span className="text-zinc-500 block">Frame Rate</span>
                      <span className="font-mono font-medium text-white">{video.fps} FPS</span>
                    </div>

                    <div className="bg-zinc-800/50 p-2 rounded-lg">
                      <span className="text-zinc-500 block">File Size</span>
                      <span className="font-mono font-medium text-white">
                        {formatBytes(video.size)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800 text-[11px]">
                    <span className="text-zinc-500 block">Format & MIME:</span>
                    <span className="font-mono text-zinc-300">{video.type}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-purple-950/20 border border-purple-800/40 text-[11px] text-purple-300">
                  <span className="font-semibold block text-white mb-1">Local Processing</span>
                  Your video is loaded locally into the browser memory sandbox. No data is uploaded to external cloud servers.
                </div>

                <button
                  onClick={resetEditor}
                  className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-rose-950/40 text-zinc-400 hover:text-rose-300 border border-zinc-800 transition text-xs font-semibold"
                >
                  Change / Remove Video
                </button>
              </>
            ) : (
              <div className="text-center py-8 text-zinc-500 text-xs">
                No video imported yet.
              </div>
            )}
          </div>
        )}

        {activeTool === 'ai-clips' && <AIHighlightsPanel />}
        {activeTool === 'captions' && <CaptionEditor />}
        {activeTool === 'audio' && <AudioEditor />}
        {activeTool === 'text' && <TextOverlayEditor />}
        {activeTool === 'effects' && <VisualEffectsPanel />}
        {activeTool === 'filters' && <FilterPresets />}
      </div>
    </aside>
  );
};
