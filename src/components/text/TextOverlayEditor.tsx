import React, { useState } from 'react';
import { Type, Plus, Trash2, Sparkles, Palette, Layers } from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';

export const AVAILABLE_FONTS = [
  { id: 'Impact, Arial Black, sans-serif', label: 'Impact (Viral Shorts)' },
  { id: "'Bebas Neue', sans-serif", label: 'Bebas Neue (Bold Headline)' },
  { id: "'Montserrat', sans-serif", label: 'Montserrat (Ultra Clean)' },
  { id: "'Poppins', sans-serif", label: 'Poppins (Modern Social)' },
  { id: "'Oswald', sans-serif", label: 'Oswald (Punchy Condensed)' },
  { id: "'Playfair Display', serif", label: 'Playfair Display (Luxury Serif)' },
  { id: "'Inter', sans-serif", label: 'Inter (Technical Minimal)' },
  { id: 'system-ui, sans-serif', label: 'System Sans' },
  { id: 'Courier New, monospace', label: 'Typewriter Mono' },
];

export const TextOverlayEditor: React.FC = () => {
  const { textOverlays, addTextOverlay, updateTextOverlay, removeTextOverlay, video } =
    useEditorStore();

  const [inputVal, setInputVal] = useState('🔥 MUST WATCH');
  const [selectedFont, setSelectedFont] = useState(AVAILABLE_FONTS[0].id);

  const presets = [
    { text: '🔥 VIRAL HOOK', color: '#facc15', bg: 'rgba(0,0,0,0.85)' },
    { text: '💡 KEY TAKEAWAY', color: '#ffffff', bg: 'rgba(147, 51, 234, 0.85)' },
    { text: '👉 FOLLOW FOR PART 2', color: '#38bdf8', bg: 'rgba(0,0,0,0.85)' },
    { text: '@yourchannel', color: '#ffffff', bg: 'rgba(0,0,0,0.5)' },
    { text: '⚠️ WAIT FOR THE END', color: '#f43f5e', bg: 'rgba(0,0,0,0.9)' },
  ];

  const handleAdd = (customText?: string, customColor?: string, customBg?: string) => {
    const textToAdd = customText || inputVal.trim() || 'New Text Callout';
    addTextOverlay({
      text: textToAdd,
      x: 50,
      y: 22,
      fontSize: 32,
      fontFamily: selectedFont,
      fontWeight: '800',
      color: customColor || '#ffffff',
      backgroundColor: customBg || 'rgba(0, 0, 0, 0.75)',
      padding: 10,
      borderRadius: 10,
      opacity: 1,
      startTime: 0,
      endTime: video?.duration || 10,
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 select-none text-xs text-zinc-300 gap-4">
      {/* Quick Add Bar */}
      <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-3">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5 text-purple-400" />
          Add Text Callout / Hook Title
        </span>

        <div className="flex gap-2">
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="Type your title or watermark..."
            className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white text-xs placeholder-zinc-500"
          />
          <button
            onClick={() => handleAdd()}
            className="px-3.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-medium flex items-center gap-1 shadow transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>

        {/* Font Selector */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] text-zinc-400">Choose Font Style</label>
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

        {/* One-Click Presets */}
        <div className="flex flex-col gap-1.5 pt-1 border-t border-zinc-800">
          <span className="text-[10px] text-zinc-400 font-medium">1-Click Viral Presets:</span>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p, idx) => (
              <button
                key={idx}
                onClick={() => handleAdd(p.text, p.color, p.bg)}
                className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-200 border border-zinc-700 transition font-medium"
              >
                {p.text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Overlays List */}
      <div className="flex flex-col gap-2">
        <span className="font-semibold text-white">Active Text Overlays</span>
        {textOverlays.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-zinc-800 text-center text-zinc-500 text-[11px]">
            No text overlays yet. Click "Add" or any viral preset above!
          </div>
        ) : (
          textOverlays.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => updateTextOverlay(item.id, { text: e.target.value })}
                  style={{ fontFamily: item.fontFamily }}
                  className="font-bold text-white bg-transparent border-b border-zinc-700 pb-0.5 focus:border-purple-500 focus:outline-none flex-1 mr-2 text-sm"
                />
                <button
                  onClick={() => removeTextOverlay(item.id)}
                  className="text-zinc-500 hover:text-rose-400 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Font Selector for this specific text overlay */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-zinc-400">Font</label>
                <select
                  value={item.fontFamily}
                  onChange={(e) =>
                    updateTextOverlay(item.id, { fontFamily: e.target.value })
                  }
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-md px-2 py-1 text-white text-[11px]"
                >
                  {AVAILABLE_FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Position & Size */}
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <span className="text-zinc-400 block mb-0.5">Vertical Y: {item.y}%</span>
                  <input
                    type="range"
                    min="5"
                    max="95"
                    value={item.y}
                    onChange={(e) => updateTextOverlay(item.id, { y: Number(e.target.value) })}
                    className="w-full h-1 bg-zinc-800 rounded accent-purple-500"
                  />
                </div>
                <div>
                  <span className="text-zinc-400 block mb-0.5">Size: {item.fontSize}px</span>
                  <input
                    type="range"
                    min="18"
                    max="60"
                    value={item.fontSize}
                    onChange={(e) =>
                      updateTextOverlay(item.id, { fontSize: Number(e.target.value) })
                    }
                    className="w-full h-1 bg-zinc-800 rounded accent-purple-500"
                  />
                </div>
              </div>

              {/* Colors */}
              <div className="grid grid-cols-2 gap-2 text-[10px] pt-1 border-t border-zinc-800">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={item.color}
                    onChange={(e) => updateTextOverlay(item.id, { color: e.target.value })}
                    className="w-6 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
                  />
                  <span className="text-zinc-400">Text Color</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={item.backgroundColor.startsWith('#') ? item.backgroundColor : '#000000'}
                    onChange={(e) =>
                      updateTextOverlay(item.id, { backgroundColor: e.target.value })
                    }
                    className="w-6 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
                  />
                  <span className="text-zinc-400">Backdrop Box</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
