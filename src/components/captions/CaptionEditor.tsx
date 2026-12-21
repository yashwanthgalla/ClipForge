import React from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  Type,
  Palette,
  Sliders,
  Check,
} from 'lucide-react';
import { useCaptionsStore, CAPTION_PRESETS } from '../../store/captionsStore';
import { useEditorStore } from '../../store/editorStore';
import { CaptionPreset } from '../../types/captions';
import { formatTime } from '../../utils/timeUtils';

export const CaptionEditor: React.FC = () => {
  const {
    subtitles,
    style,
    enabled,
    setEnabled,
    setStyle,
    applyPreset,
    addSubtitle,
    updateSubtitle,
    deleteSubtitle,
    selectedSubtitleId,
    setSelectedSubtitleId,
  } = useCaptionsStore();

  const { currentTime } = useEditorStore();

  const presets: { id: CaptionPreset; label: string; desc: string }[] = [
    { id: 'karaoke', label: 'Karaoke Glow', desc: 'Active word highlight with gold neon glow' },
    { id: 'bold', label: 'Bold Punch', desc: 'Heavy uppercase impact font with heavy stroke' },
    { id: 'social', label: 'Social Viral', desc: 'High-contrast TikTok style with green highlight' },
    { id: 'classic', label: 'Classic Box', desc: 'Dark rounded backdrop with clean white text' },
    { id: 'minimal', label: 'Minimalist', desc: 'Elegant translucent overlay with clean typography' },
  ];

  const fonts = [
    { id: 'Impact, Arial Black, sans-serif', label: 'Impact (Viral Shorts)' },
    { id: "'Bebas Neue', sans-serif", label: 'Bebas Neue (Bold Tall)' },
    { id: "'Montserrat', sans-serif", label: 'Montserrat (Ultra Clean)' },
    { id: "'Poppins', sans-serif", label: 'Poppins (Smooth Modern)' },
    { id: "'Oswald', sans-serif", label: 'Oswald (Condensed Punch)' },
    { id: "'Playfair Display', serif", label: 'Playfair Display (Serif)' },
    { id: 'Inter, sans-serif', label: 'Inter (Technical)' },
    { id: 'system-ui, sans-serif', label: 'System Sans' },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 select-none text-xs text-zinc-300 gap-5">
      {/* Enable/Disable Toggle */}
      <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800">
        <div>
          <span className="font-semibold text-white block">Burn-in Captions</span>
          <span className="text-[11px] text-zinc-400">Render styled animated subtitles into export</span>
        </div>
        <button
          onClick={() => setEnabled(!enabled)}
          className={`w-11 h-6 rounded-full transition-colors relative ${
            enabled ? 'bg-purple-600' : 'bg-zinc-800'
          }`}
        >
          <div
            className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Preset Styles */}
      <div className="flex flex-col gap-2">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-purple-400" />
          Caption Style Presets
        </span>
        <div className="grid grid-cols-1 gap-2">
          {presets.map((p) => {
            const isSelected = style.preset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => applyPreset(p.id)}
                className={`p-2.5 rounded-xl text-left border transition flex items-center justify-between ${
                  isSelected
                    ? 'border-purple-500 bg-purple-500/10 text-white'
                    : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-900 text-zinc-300'
                }`}
              >
                <div>
                  <div className="font-semibold text-xs flex items-center gap-1.5">
                    {p.label}
                    {isSelected && <Check className="w-3.5 h-3.5 text-purple-400" />}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{p.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Typography & Colors */}
      <div className="flex flex-col gap-3 p-3 rounded-xl bg-zinc-900/70 border border-zinc-800">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5 text-zinc-400" />
          Custom Appearance
        </span>

        {/* Font Family */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] text-zinc-400">Font</label>
          <select
            value={style.fontFamily}
            onChange={(e) => setStyle({ fontFamily: e.target.value })}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
          >
            {fonts.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        {/* Font Size */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Font Size</span>
            <span className="font-mono text-zinc-300">{style.fontSize}px</span>
          </div>
          <input
            type="range"
            min="20"
            max="50"
            value={style.fontSize}
            onChange={(e) => setStyle({ fontSize: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>

        {/* Colors (Text & Highlight) */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Text Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={style.textColor}
                onChange={(e) => setStyle({ textColor: e.target.value })}
                className="w-7 h-7 rounded border border-zinc-700 bg-transparent cursor-pointer"
              />
              <span className="font-mono text-[10px] text-zinc-300 uppercase">
                {style.textColor}
              </span>
            </div>
          </div>

          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Active Glow Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={style.highlightColor}
                onChange={(e) => setStyle({ highlightColor: e.target.value })}
                className="w-7 h-7 rounded border border-zinc-700 bg-transparent cursor-pointer"
              />
              <span className="font-mono text-[10px] text-zinc-300 uppercase">
                {style.highlightColor}
              </span>
            </div>
          </div>
        </div>

        {/* Vertical Position slider */}
        <div className="flex flex-col gap-1 pt-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Vertical Offset (Y%)</span>
            <span className="font-mono text-zinc-300">{style.yOffset}%</span>
          </div>
          <input
            type="range"
            min="20"
            max="90"
            value={style.yOffset}
            onChange={(e) => setStyle({ yOffset: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>

        {/* Uppercase toggle */}
        <div className="flex items-center justify-between pt-1 border-t border-zinc-800">
          <span className="text-[11px] text-zinc-400">ALL CAPS</span>
          <button
            onClick={() => setStyle({ uppercase: !style.uppercase })}
            className={`w-9 h-5 rounded-full transition-colors relative ${
              style.uppercase ? 'bg-purple-600' : 'bg-zinc-800'
            }`}
          >
            <div
              className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform ${
                style.uppercase ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Subtitles Transcript List */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white">Transcript Segments</span>
          <button
            onClick={() =>
              addSubtitle(
                currentTime,
                currentTime + 3,
                'New viral caption'
              )
            }
            className="flex items-center gap-1 text-[11px] text-purple-400 hover:text-purple-300 font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Caption
          </button>
        </div>

        <div className="flex flex-col gap-2">
          {subtitles.map((sub) => {
            const isSelected = sub.id === selectedSubtitleId;
            return (
              <div
                key={sub.id}
                onClick={() => setSelectedSubtitleId(sub.id)}
                className={`p-3 rounded-xl border transition ${
                  isSelected
                    ? 'border-purple-500 bg-purple-500/10'
                    : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-900'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-400">
                    <input
                      type="number"
                      step="0.1"
                      value={sub.start}
                      onChange={(e) =>
                        updateSubtitle(sub.id, { start: Number(e.target.value) })
                      }
                      className="w-14 bg-zinc-800 rounded px-1.5 py-0.5 text-zinc-200 border border-zinc-700"
                    />
                    <span>to</span>
                    <input
                      type="number"
                      step="0.1"
                      value={sub.end}
                      onChange={(e) =>
                        updateSubtitle(sub.id, { end: Number(e.target.value) })
                      }
                      className="w-14 bg-zinc-800 rounded px-1.5 py-0.5 text-zinc-200 border border-zinc-700"
                    />
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSubtitle(sub.id);
                    }}
                    className="text-zinc-500 hover:text-rose-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  value={sub.text}
                  onChange={(e) => updateSubtitle(sub.id, { text: e.target.value })}
                  rows={2}
                  className="w-full bg-zinc-800/80 border border-zinc-700/80 rounded-lg p-2 text-white text-xs resize-none focus:outline-none focus:border-purple-500"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
