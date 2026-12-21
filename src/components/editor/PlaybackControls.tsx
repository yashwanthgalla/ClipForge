import React, { useEffect } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { formatTime, formatTimecode } from '../../utils/timeUtils';

interface PlaybackControlsProps {
  onPlayPause: () => void;
  onSeek: (time: number) => void;
}

export const PlaybackControls: React.FC<PlaybackControlsProps> = ({
  onPlayPause,
  onSeek,
}) => {
  const {
    video,
    currentTime,
    isPlaying,
    playbackRate,
    setPlaybackRate,
    volume,
    isMuted,
    setEffects,
  } = useEditorStore();

  const { audioSettings, setAudioSettings } = useTimelineStore();

  const duration = video?.duration || 10;

  // Keyboard shortcut listener for spacebar play/pause & arrow keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        onPlayPause();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        onSeek(Math.max(0, currentTime - (e.shiftKey ? 1 : 1 / 30)));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        onSeek(Math.min(duration, currentTime + (e.shiftKey ? 1 : 1 / 30)));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentTime, duration, onPlayPause, onSeek]);

  const stepFrame = (frames: number) => {
    const fps = video?.fps || 30;
    const newTime = Math.min(Math.max(0, currentTime + frames * (1 / fps)), duration);
    onSeek(newTime);
  };

  return (
    <div className="h-12 bg-zinc-950 border-t border-zinc-800/80 px-4 flex items-center justify-between select-none shrink-0 z-20">
      {/* Left: Timecode and Duration */}
      <div className="flex items-center gap-3">
        <div className="font-mono text-xs text-white bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded-md flex items-center gap-1.5">
          <span className="font-bold text-purple-400">{formatTime(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatTime(duration)}</span>
        </div>
        <span className="hidden sm:inline font-mono text-[10px] text-zinc-500">
          SMPTE {formatTimecode(currentTime)}
        </span>
      </div>

      {/* Center: Main Transport Buttons */}
      <div className="flex items-center gap-1.5">
        {/* Step -1s */}
        <button
          onClick={() => onSeek(Math.max(0, currentTime - 1))}
          title="Back 1 Second (Shift+Left)"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
        >
          <SkipBack className="w-4 h-4" />
        </button>

        {/* Step -1 Frame */}
        <button
          onClick={() => stepFrame(-1)}
          title="Previous Frame (Left Arrow)"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Play/Pause Main Button */}
        <button
          onClick={onPlayPause}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          className="w-10 h-10 rounded-full bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center shadow-lg shadow-purple-600/30 transition transform active:scale-95 mx-1"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-white" />
          ) : (
            <Play className="w-4 h-4 fill-white ml-0.5" />
          )}
        </button>

        {/* Step +1 Frame */}
        <button
          onClick={() => stepFrame(1)}
          title="Next Frame (Right Arrow)"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Step +1s */}
        <button
          onClick={() => onSeek(Math.min(duration, currentTime + 1))}
          title="Forward 1 Second (Shift+Right)"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
        >
          <SkipForward className="w-4 h-4" />
        </button>
      </div>

      {/* Right: Playback Speed & Volume */}
      <div className="flex items-center gap-3">
        {/* Playback speed selector */}
        <div className="flex items-center gap-1">
          {[0.5, 1, 1.5, 2].map((rate) => (
            <button
              key={rate}
              onClick={() => setPlaybackRate(rate)}
              className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-medium transition ${
                playbackRate === rate
                  ? 'bg-zinc-700 text-white font-bold'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>

        {/* Volume & Mute */}
        <div className="flex items-center gap-1.5 pl-3 border-l border-zinc-800">
          <button
            onClick={() => setAudioSettings({ isMuted: !audioSettings.isMuted })}
            className="p-1 rounded text-zinc-400 hover:text-white transition"
          >
            {audioSettings.isMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min="0"
            max="150"
            value={audioSettings.isMuted ? 0 : audioSettings.videoVolume}
            onChange={(e) =>
              setAudioSettings({
                videoVolume: Number(e.target.value),
                isMuted: false,
              })
            }
            className="w-16 h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
          />
        </div>
      </div>
    </div>
  );
};
