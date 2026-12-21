import React from 'react';
import {
  FileVideo,
  Sparkles,
  Subtitles,
  Volume2,
  Type,
  Wand2,
  SlidersHorizontal,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { EditorTool } from '../../types/editor';

interface ToolItem {
  id: EditorTool;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

export const Sidebar: React.FC = () => {
  const { activeTool, setActiveTool } = useEditorStore();

  const tools: ToolItem[] = [
    { id: 'media', label: 'Media', icon: FileVideo },
    { id: 'ai-clips', label: 'AI Clips', icon: Sparkles, badge: 'AI' },
    { id: 'captions', label: 'Captions', icon: Subtitles },
    { id: 'audio', label: 'Audio', icon: Volume2 },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'effects', label: 'Effects', icon: Wand2 },
    { id: 'filters', label: 'Filters', icon: SlidersHorizontal },
  ];

  return (
    <aside className="w-20 bg-zinc-950 border-r border-zinc-800/80 flex flex-col items-center py-3 select-none z-20 shrink-0">
      <div className="flex flex-col gap-1 w-full px-2">
        {tools.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;

          return (
            <button
              key={tool.id}
              onClick={() => setActiveTool(tool.id)}
              className={`relative flex flex-col items-center justify-center py-2.5 px-1 rounded-xl transition-all duration-200 group ${
                isActive
                  ? 'bg-purple-600/15 text-purple-400 border border-purple-500/30'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
              }`}
            >
              {tool.badge && (
                <span className="absolute top-1.5 right-1.5 text-[8px] font-bold px-1 py-0.2 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-sm">
                  {tool.badge}
                </span>
              )}
              <Icon
                className={`w-5 h-5 mb-1 transition-transform group-hover:scale-110 ${
                  isActive ? 'text-purple-400' : 'text-zinc-400 group-hover:text-zinc-200'
                }`}
              />
              <span className="text-[10px] font-medium tracking-tight">{tool.label}</span>
              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-purple-500 rounded-r" />
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
};
