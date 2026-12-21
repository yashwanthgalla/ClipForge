import React from 'react';
import { Wand2, RotateCw, Sparkles, Layers } from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { BackgroundMode } from '../../types/video';

export const VisualEffectsPanel: React.FC = () => {
  const { effects, setEffects, crop, setCrop } = useEditorStore();

  const backgroundModes: { id: BackgroundMode; label: string; desc: string }[] = [
    { id: 'blur', label: 'Blurred Video', desc: 'Blown-up video blur behind crop' },
    { id: 'black', label: 'Cinematic Black', desc: 'Clean pure black border' },
    { id: 'color', label: 'Custom Color', desc: 'Brand accent background color' },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 select-none text-xs text-zinc-300 gap-5">
      {/* Background Style Mode */}
      <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-3">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-purple-400" />
          Portrait Background Mode
        </span>

        <div className="grid grid-cols-1 gap-2">
          {backgroundModes.map((m) => {
            const isSelected = effects.backgroundMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setEffects({ backgroundMode: m.id })}
                className={`p-2.5 rounded-xl text-left border transition ${
                  isSelected
                    ? 'border-purple-500 bg-purple-500/10 text-white'
                    : 'border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900 text-zinc-300'
                }`}
              >
                <div className="font-semibold text-xs">{m.label}</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">{m.desc}</div>
              </button>
            );
          })}
        </div>

        {effects.backgroundMode === 'color' && (
          <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
            <input
              type="color"
              value={effects.backgroundColor}
              onChange={(e) => setEffects({ backgroundColor: e.target.value })}
              className="w-7 h-7 rounded border border-zinc-700 bg-transparent cursor-pointer"
            />
            <span className="font-mono text-[11px] text-zinc-300 uppercase">
              {effects.backgroundColor}
            </span>
          </div>
        )}
      </div>

      {/* Color Grading Sliders */}
      <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-indigo-400" />
            Color Adjustments
          </span>
          <button
            onClick={() =>
              setEffects({
                brightness: 0,
                contrast: 0,
                saturation: 0,
                blur: 0,
                vignette: 0,
              })
            }
            className="text-[10px] text-zinc-500 hover:text-white transition"
          >
            Reset
          </button>
        </div>

        {/* Brightness */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Brightness</span>
            <span className="font-mono text-zinc-300">{effects.brightness > 0 ? `+${effects.brightness}` : effects.brightness}</span>
          </div>
          <input
            type="range"
            min="-50"
            max="50"
            value={effects.brightness}
            onChange={(e) => setEffects({ brightness: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>

        {/* Contrast */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Contrast</span>
            <span className="font-mono text-zinc-300">{effects.contrast > 0 ? `+${effects.contrast}` : effects.contrast}</span>
          </div>
          <input
            type="range"
            min="-50"
            max="50"
            value={effects.contrast}
            onChange={(e) => setEffects({ contrast: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>

        {/* Saturation */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Saturation</span>
            <span className="font-mono text-zinc-300">{effects.saturation > 0 ? `+${effects.saturation}` : effects.saturation}</span>
          </div>
          <input
            type="range"
            min="-50"
            max="50"
            value={effects.saturation}
            onChange={(e) => setEffects({ saturation: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>

        {/* Vignette */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Cinematic Vignette</span>
            <span className="font-mono text-zinc-300">{effects.vignette}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={effects.vignette}
            onChange={(e) => setEffects({ vignette: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>
      </div>

      {/* Rotation & Zoom */}
      <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-3">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <RotateCw className="w-3.5 h-3.5 text-zinc-400" />
          Geometry & Framing
        </span>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Subject Zoom</span>
            <span className="font-mono text-zinc-300">{crop.zoom}x</span>
          </div>
          <input
            type="range"
            min="1"
            max="3"
            step="0.05"
            value={crop.zoom}
            onChange={(e) => setCrop({ zoom: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>
      </div>
    </div>
  );
};
