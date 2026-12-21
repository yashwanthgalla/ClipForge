import React, { useRef, useState, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { FrameSelector } from './FrameSelector';
import { PortraitPreview } from './PortraitPreview';
import { PlaybackControls } from './PlaybackControls';
import { Layers, Smartphone } from 'lucide-react';

export const VideoWorkspace: React.FC = () => {
  const {
    video,
    currentTime,
    setCurrentTime,
    isPlaying,
    setIsPlaying,
    playbackRate,
    previewMode,
  } = useEditorStore();

  const { audioSettings } = useTimelineStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [videoDims, setVideoDims] = useState({
    containerWidth: 0,
    containerHeight: 0,
    renderedVideoWidth: 0,
    renderedVideoHeight: 0,
    offsetX: 0,
    offsetY: 0,
  });

  const updateDimensions = useCallback(() => {
    const container = containerRef.current;
    if (!container || !video) return;

    const cW = container.clientWidth;
    const cH = container.clientHeight;
    if (cW <= 0 || cH <= 0) return;

    const vW = video.width || 1920;
    const vH = video.height || 1080;

    const videoRatio = vW / vH;
    const containerRatio = cW / cH;

    let rW: number;
    let rH: number;

    if (videoRatio > containerRatio) {
      rW = cW;
      rH = cW / videoRatio;
    } else {
      rH = cH;
      rW = cH * videoRatio;
    }

    const offX = (cW - rW) / 2;
    const offY = (cH - rH) / 2;

    setVideoDims({
      containerWidth: cW,
      containerHeight: cH,
      renderedVideoWidth: rW,
      renderedVideoHeight: rH,
      offsetX: offX,
      offsetY: offY,
    });
  }, [video]);

  useEffect(() => {
    updateDimensions();
    const ro = new ResizeObserver(() => updateDimensions());
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('resize', updateDimensions);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateDimensions);
    };
  }, [updateDimensions, previewMode]);

  // Sync play/pause with HTML5 Video element
  useEffect(() => {
    const v = videoElement;
    if (!v) return;

    if (isPlaying) {
      v.playbackRate = playbackRate;
      v.play().catch(() => setIsPlaying(false));
    } else {
      v.pause();
    }
  }, [isPlaying, playbackRate, setIsPlaying, videoElement]);

  // Sync volume & mute
  useEffect(() => {
    const v = videoElement;
    if (!v) return;
    v.volume = Math.min(1, Math.max(0, audioSettings.videoVolume / 100));
    v.muted = audioSettings.isMuted;
  }, [audioSettings, videoElement]);

  // Ensure first frame is decoded when video loads
  const handleVideoLoaded = () => {
    const v = videoRef.current;
    if (v) {
      if (v.currentTime === 0) {
        v.currentTime = 0.001;
      }
      updateDimensions();
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (v && Math.abs(v.currentTime - currentTime) > 0.05) {
      setCurrentTime(v.currentTime);
    }
  };

  const handlePlayPause = () => {
    setIsPlaying(!isPlaying);
  };

  const handleSeek = (time: number) => {
    const v = videoRef.current;
    if (v) {
      v.currentTime = time;
    }
    setCurrentTime(time);
  };

  if (!video) return null;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-zinc-950 select-none">
      {/* Main Preview Panels Area */}
      <div className="flex-1 flex overflow-hidden p-3 gap-3">
        {/* Panel 1: Original Video with Interactive Frame Selector */}
        {(previewMode === 'split' || previewMode === 'original') && (
          <div className="flex-1 flex flex-col rounded-xl overflow-hidden bg-zinc-900/60 border border-zinc-800/80 shadow-lg relative min-w-0">
            {/* Header pill */}
            <div className="h-8 bg-zinc-900/90 border-b border-zinc-800 px-3 flex items-center justify-between text-xs text-zinc-400 shrink-0">
              <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                Original Frame & Crop Selector
              </span>
              <span className="text-[10px] text-zinc-500 font-mono">
                {video.width}×{video.height} Source
              </span>
            </div>

            {/* Video + Frame Selector Container */}
            <div
              ref={containerRef}
              className="flex-1 relative flex items-center justify-center overflow-hidden p-2 bg-black/40"
            >
              <video
                ref={(node) => {
                  videoRef.current = node;
                  if (node && node !== videoElement) {
                    setVideoElement(node);
                  }
                }}
                src={video.url}
                playsInline
                preload="auto"
                muted={audioSettings.isMuted}
                onLoadedData={handleVideoLoaded}
                onLoadedMetadata={handleVideoLoaded}
                onCanPlay={handleVideoLoaded}
                onTimeUpdate={handleTimeUpdate}
                onEnded={() => setIsPlaying(false)}
                className="max-h-full max-w-full object-contain pointer-events-none rounded shadow"
              />

              {/* Interactive Frame Selector Overlay */}
              {videoDims.renderedVideoWidth > 0 && (
                <FrameSelector
                  containerWidth={videoDims.containerWidth}
                  containerHeight={videoDims.containerHeight}
                  renderedVideoWidth={videoDims.renderedVideoWidth}
                  renderedVideoHeight={videoDims.renderedVideoHeight}
                  offsetX={videoDims.offsetX}
                  offsetY={videoDims.offsetY}
                />
              )}
            </div>
          </div>
        )}

        {/* Panel 2: Live Portrait Rendered Preview */}
        {(previewMode === 'split' || previewMode === 'portrait') && (
          <div
            className={`flex flex-col rounded-xl overflow-hidden bg-zinc-900/60 border border-zinc-800/80 shadow-lg relative ${
              previewMode === 'split' ? 'w-[380px] lg:w-[440px] xl:w-[480px] shrink-0' : 'flex-1'
            }`}
          >
            {/* Header pill */}
            <div className="h-8 bg-zinc-900/90 border-b border-zinc-800 px-3 flex items-center justify-between text-xs text-zinc-400 shrink-0">
              <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                <Smartphone className="w-3.5 h-3.5 text-pink-400" />
                Portrait Result Preview
              </span>
              <span className="text-[10px] text-zinc-500 font-mono">Real-time Canvas</span>
            </div>

            {/* Portrait Preview Canvas */}
            <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-black/80">
              <PortraitPreview videoElement={videoElement} />
            </div>
          </div>
        )}
      </div>

      {/* Playback Controls Bar */}
      <PlaybackControls onPlayPause={handlePlayPause} onSeek={handleSeek} />
    </div>
  );
};
