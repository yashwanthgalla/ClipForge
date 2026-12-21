import React from 'react';
import { useEditorStore } from '../../store/editorStore';
import { Sparkles, Check } from 'lucide-react';

interface FilterItem {
  id: string;
  name: string;
  desc: string;
  colorGrad: string;
}

export const FilterPresets: React.FC = () => {
  const { effects, setEffects } = useEditorStore();

  const filters: FilterItem[] = [
    {
      id: 'none',
      name: 'Normal (Original)',
      desc: 'True camera colors without grading',
      colorGrad: 'from-zinc-700 to-zinc-900',
    },
    {
      id: 'vibrant',
      name: 'Vibrant Pop',
      desc: 'Enhanced punchy saturation for shorts & reels',
      colorGrad: 'from-pink-500 via-purple-500 to-indigo-600',
    },
    {
      id: 'cinema',
      name: 'Cinematic Movie',
      desc: 'Teal & orange film tonal curve',
      colorGrad: 'from-amber-600 via-teal-700 to-cyan-900',
    },
    {
      id: 'moody',
      name: 'Moody Dark',
      desc: 'High contrast, muted tones for podcasts',
      colorGrad: 'from-zinc-900 via-indigo-950 to-slate-900',
    },
    {
      id: 'warm',
      name: 'Warm Sunset',
      desc: 'Golden hour skin tone warming',
      colorGrad: 'from-amber-500 via-orange-600 to-rose-700',
    },
    {
      id: 'cool',
      name: 'Cool Studio',
      desc: 'Crisp high-tech studio feel',
      colorGrad: 'from-cyan-500 via-blue-600 to-indigo-800',
    },
    {
      id: 'bw',
      name: 'Monochrome Dramatic',
      desc: 'Pure black & white with deep blacks',
      colorGrad: 'from-zinc-100 to-zinc-900',
    },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 select-none text-xs text-zinc-300 gap-3">
      <span className="font-semibold text-white flex items-center gap-1.5 mb-1">
        <Sparkles className="w-3.5 h-3.5 text-purple-400" />
        Grading LUT Presets
      </span>

      <div className="grid grid-cols-1 gap-2.5">
        {filters.map((f) => {
          const isSelected = effects.filterPreset === f.id;
          return (
            <button
              key={f.id}
              onClick={() => setEffects({ filterPreset: f.id })}
              className={`p-3 rounded-xl border text-left flex items-center gap-3 transition ${
                isSelected
                  ? 'border-purple-500 bg-purple-500/10 text-white shadow-md'
                  : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-900 text-zinc-300'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-lg bg-gradient-to-tr ${f.colorGrad} shrink-0 border border-white/20 shadow`}
              />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-xs flex items-center justify-between">
                  <span>{f.name}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-purple-400" />}
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">{f.desc}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
