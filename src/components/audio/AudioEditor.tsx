import React, { useRef } from 'react';
import { Volume2, VolumeX, Music, Upload, Sliders } from 'lucide-react';
import { useTimelineStore } from '../../store/timelineStore';
import { createManagedObjectURL } from '../../utils/memoryUtils';

export const AudioEditor: React.FC = () => {
  const { audioSettings, setAudioSettings } = useTimelineStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleMusicUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = createManagedObjectURL(file);
      setAudioSettings({
        bgMusicFile: file,
        bgMusicUrl: url,
        bgMusicName: file.name,
      });
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 select-none text-xs text-zinc-300 gap-5">
      {/* Video Audio Track Section */}
      <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-3">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5 text-purple-400" />
          Original Video Audio
        </span>

        {/* Volume Slider */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Volume</span>
            <span className="font-mono text-zinc-300">{audioSettings.videoVolume}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="200"
            value={audioSettings.videoVolume}
            onChange={(e) => setAudioSettings({ videoVolume: Number(e.target.value) })}
            className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
        </div>

        {/* Mute toggle */}
        <div className="flex items-center justify-between pt-1 border-t border-zinc-800">
          <span className="text-[11px] text-zinc-400">Mute Original Audio</span>
          <button
            onClick={() => setAudioSettings({ isMuted: !audioSettings.isMuted })}
            className={`w-9 h-5 rounded-full transition-colors relative ${
              audioSettings.isMuted ? 'bg-rose-600' : 'bg-zinc-800'
            }`}
          >
            <div
              className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform ${
                audioSettings.isMuted ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {/* Fade In / Fade Out */}
        <div className="grid grid-cols-2 gap-3 pt-1 border-t border-zinc-800">
          <div>
            <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
              <span>Fade In</span>
              <span>{audioSettings.fadeInDuration}s</span>
            </div>
            <input
              type="range"
              min="0"
              max="3"
              step="0.5"
              value={audioSettings.fadeInDuration}
              onChange={(e) => setAudioSettings({ fadeInDuration: Number(e.target.value) })}
              className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
              <span>Fade Out</span>
              <span>{audioSettings.fadeOutDuration}s</span>
            </div>
            <input
              type="range"
              min="0"
              max="3"
              step="0.5"
              value={audioSettings.fadeOutDuration}
              onChange={(e) => setAudioSettings({ fadeOutDuration: Number(e.target.value) })}
              className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
            />
          </div>
        </div>
      </div>

      {/* Background Music Section */}
      <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-3">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <Music className="w-3.5 h-3.5 text-indigo-400" />
          Background Music
        </span>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleMusicUpload}
          accept="audio/mp3,audio/wav,audio/aac,audio/m4a,audio/*"
          className="hidden"
        />

        {audioSettings.bgMusicName ? (
          <div className="p-2.5 rounded-lg bg-zinc-800/80 border border-zinc-700/80 flex items-center justify-between">
            <div className="truncate pr-2">
              <span className="font-medium text-white block truncate text-[11px]">
                {audioSettings.bgMusicName}
              </span>
              <span className="text-[10px] text-purple-400">Custom Audio Loaded</span>
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="text-[10px] text-zinc-400 hover:text-white underline shrink-0"
            >
              Replace
            </button>
          </div>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="border border-dashed border-zinc-700 hover:border-purple-500/60 p-4 rounded-xl flex flex-col items-center gap-1.5 text-center text-zinc-400 hover:text-white transition bg-zinc-900/40"
          >
            <Upload className="w-4 h-4 text-purple-400" />
            <span className="font-medium text-[11px]">Upload Custom Music</span>
            <span className="text-[10px] text-zinc-500">MP3, WAV, AAC</span>
          </button>
        )}

        {/* Music Volume */}
        {audioSettings.bgMusicName && (
          <div className="flex flex-col gap-1 pt-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-400">Music Volume</span>
              <span className="font-mono text-zinc-300">{audioSettings.bgMusicVolume}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={audioSettings.bgMusicVolume}
              onChange={(e) => setAudioSettings({ bgMusicVolume: Number(e.target.value) })}
              className="w-full h-1 bg-zinc-800 rounded appearance-none cursor-pointer accent-purple-500"
            />
          </div>
        )}
      </div>
    </div>
  );
};
