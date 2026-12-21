import React, { useRef, useState, useCallback } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';
import { Crosshair, RotateCcw, ZoomIn, ZoomOut, Key } from 'lucide-react';

interface FrameSelectorProps {
  containerWidth: number;
  containerHeight: number;
  renderedVideoWidth: number;
  renderedVideoHeight: number;
  offsetX: number;
  offsetY: number;
}

type HandleType = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const FrameSelector: React.FC<FrameSelectorProps> = ({
  renderedVideoWidth,
  renderedVideoHeight,
  offsetX,
  offsetY,
}) => {
  const {
    video,
    crop,
    setCrop,
    centerCrop,
    resetCrop,
    aspectRatio,
    currentTime,
    keyframes,
    addCropKeyframe,
  } = useEditorStore();

  const [activeHandle, setActiveHandle] = useState<HandleType | null>(null);
  const dragStartRef = useRef<{
    startX: number;
    startY: number;
    initialCrop: typeof crop;
  } | null>(null);

  // Scale factors between actual video pixels and rendered display pixels
  const scale = video ? renderedVideoWidth / video.width : 0;

  // Convert crop rect in video pixels into display pixels
  const displayX = offsetX + crop.x * scale;
  const displayY = offsetY + crop.y * scale;
  const displayW = crop.width * scale;
  const displayH = crop.height * scale;

  const targetRatio = ASPECT_RATIOS[aspectRatio]?.ratio ?? (9 / 16);
  const isCustomRatio = aspectRatio === 'custom';

  const hasKeyframeNow = keyframes.some(
    (k) => Math.abs(k.time - currentTime) < 0.1
  );

  const handlePointerDown = (e: React.PointerEvent, handle: HandleType) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    setActiveHandle(handle);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialCrop: { ...crop },
    };
  };

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!activeHandle || !dragStartRef.current || !video) return;

      const deltaScreenX = e.clientX - dragStartRef.current.startX;
      const deltaScreenY = e.clientY - dragStartRef.current.startY;

      // Convert delta from screen pixels to video pixels
      const deltaVideoX = deltaScreenX / scale;
      const deltaVideoY = deltaScreenY / scale;

      const init = dragStartRef.current.initialCrop;

      if (activeHandle === 'move') {
        const newX = Math.min(Math.max(0, init.x + deltaVideoX), video.width - init.width);
        const newY = Math.min(Math.max(0, init.y + deltaVideoY), video.height - init.height);
        setCrop({ x: Math.round(newX), y: Math.round(newY) });
        return;
      }

      // Handle Resizing
      let newWidth = init.width;
      let newHeight = init.height;
      let newX = init.x;
      let newY = init.y;

      const minDim = 80;

      if (activeHandle.includes('e')) {
        newWidth = Math.max(minDim, Math.min(video.width - init.x, init.width + deltaVideoX));
        if (!isCustomRatio) {
          newHeight = newWidth / targetRatio;
        }
      } else if (activeHandle.includes('w')) {
        const potentialW = Math.max(minDim, init.width - deltaVideoX);
        const maxW = init.x + init.width;
        newWidth = Math.min(potentialW, maxW);
        newX = init.x + (init.width - newWidth);
        if (!isCustomRatio) {
          newHeight = newWidth / targetRatio;
        }
      }

      if (activeHandle.includes('s')) {
        newHeight = Math.max(minDim, Math.min(video.height - init.y, init.height + deltaVideoY));
        if (!isCustomRatio) {
          newWidth = newHeight * targetRatio;
        }
      } else if (activeHandle.includes('n')) {
        const potentialH = Math.max(minDim, init.height - deltaVideoY);
        const maxH = init.y + init.height;
        newHeight = Math.min(potentialH, maxH);
        newY = init.y + (init.height - newHeight);
        if (!isCustomRatio) {
          newWidth = newHeight * targetRatio;
        }
      }

      // Ensure dimensions do not exceed video boundaries
      if (newX + newWidth > video.width) {
        newWidth = video.width - newX;
        if (!isCustomRatio) newHeight = newWidth / targetRatio;
      }
      if (newY + newHeight > video.height) {
        newHeight = video.height - newY;
        if (!isCustomRatio) newWidth = newHeight * targetRatio;
      }

      if (newX < 0) newX = 0;
      if (newY < 0) newY = 0;

      setCrop({
        x: Math.round(newX),
        y: Math.round(newY),
        width: Math.round(newWidth),
        height: Math.round(newHeight),
      });
    },
    [activeHandle, isCustomRatio, scale, setCrop, targetRatio, video]
  );

  if (!video || renderedVideoWidth <= 0 || renderedVideoHeight <= 0) {
    return null;
  }

  const handlePointerUp = (e: React.PointerEvent) => {
    if (activeHandle) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setActiveHandle(null);
      dragStartRef.current = null;
      // Push final result to undo history
      setCrop({}, true);
    }
  };

  const handles: { type: HandleType; className: string }[] = [
    { type: 'nw', className: '-top-1.5 -left-1.5 cursor-nwse-resize' },
    { type: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
    { type: 'ne', className: '-top-1.5 -right-1.5 cursor-nesw-resize' },
    { type: 'e', className: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
    { type: 'se', className: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
    { type: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
    { type: 'sw', className: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
    { type: 'w', className: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
  ];

  return (
    <div
      className="absolute inset-0 select-none pointer-events-none"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {/* Dimmed backdrop outside crop area (Letterbox shadow) */}
      {displayW > 10 && displayH > 10 && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <mask id="crop-mask">
              <rect width="100%" height="100%" fill="white" />
              <rect
                x={displayX}
                y={displayY}
                width={displayW}
                height={displayH}
                fill="black"
              />
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="rgba(0, 0, 0, 0.65)"
            mask="url(#crop-mask)"
          />
        </svg>
      )}

      {/* The Draggable & Resizable Crop Frame */}
      <div
        style={{
          transform: `translate3d(${displayX}px, ${displayY}px, 0)`,
          width: `${displayW}px`,
          height: `${displayH}px`,
        }}
        onPointerDown={(e) => handlePointerDown(e, 'move')}
        className={`absolute top-0 left-0 border-2 pointer-events-auto cursor-move transition-colors duration-100 ${
          activeHandle
            ? 'border-purple-400 shadow-2xl shadow-purple-500/40 ring-2 ring-purple-400/30'
            : 'border-purple-500 hover:border-purple-400'
        }`}
      >
        {/* Rule of Thirds Guides */}
        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none opacity-40 hover:opacity-75 transition-opacity">
          <div className="border-r border-b border-white/40" />
          <div className="border-r border-b border-white/40" />
          <div className="border-b border-white/40" />
          <div className="border-r border-b border-white/40" />
          <div className="border-r border-b border-white/40" />
          <div className="border-b border-white/40" />
          <div className="border-r border-white/40" />
          <div className="border-r border-white/40" />
          <div />
        </div>

        {/* Center Target Indicator */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-40">
          <Crosshair className="w-6 h-6 text-white" />
        </div>

        {/* Dimension & Aspect Badge Header */}
        <div className="absolute -top-7 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-900/90 border border-purple-500/40 text-[10px] text-white font-mono shadow-md whitespace-nowrap pointer-events-none">
          <span className="font-bold text-purple-400">{aspectRatio}</span>
          <span>•</span>
          <span>{crop.width}×{crop.height}</span>
          {crop.zoom > 1 && (
            <span className="text-yellow-400 font-semibold">{crop.zoom}x</span>
          )}
        </div>

        {/* 8 Resize Handles */}
        {handles.map(({ type, className }) => (
          <div
            key={type}
            onPointerDown={(e) => handlePointerDown(e, type)}
            className={`absolute w-3.5 h-3.5 bg-white border-2 border-purple-600 rounded-sm shadow-md pointer-events-auto ${className} hover:scale-125 transition-transform`}
          />
        ))}

        {/* Floating Quick Actions Bar below crop frame */}
        <div className="absolute -bottom-9 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-1 rounded-lg bg-zinc-900/95 border border-zinc-800 text-zinc-300 shadow-xl pointer-events-auto">
          <button
            onClick={centerCrop}
            title="Center Crop Horizontally & Vertically"
            className="p-1 hover:text-white hover:bg-zinc-800 rounded transition"
          >
            <Crosshair className="w-3.5 h-3.5 text-purple-400" />
          </button>
          <button
            onClick={resetCrop}
            title="Reset Crop"
            className="p-1 hover:text-white hover:bg-zinc-800 rounded transition"
          >
            <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
          </button>
          <div className="h-3 w-px bg-zinc-700 mx-0.5" />
          <button
            onClick={() => setCrop({ zoom: Math.min(3, crop.zoom + 0.1) }, true)}
            title="Zoom In"
            className="p-1 hover:text-white hover:bg-zinc-800 rounded transition"
          >
            <ZoomIn className="w-3.5 h-3.5 text-zinc-400" />
          </button>
          <button
            onClick={() => setCrop({ zoom: Math.max(1, crop.zoom - 0.1) }, true)}
            title="Zoom Out"
            className="p-1 hover:text-white hover:bg-zinc-800 rounded transition"
          >
            <ZoomOut className="w-3.5 h-3.5 text-zinc-400" />
          </button>
          <div className="h-3 w-px bg-zinc-700 mx-0.5" />
          <button
            onClick={() => addCropKeyframe(currentTime)}
            title={hasKeyframeNow ? 'Keyframe exists at this second' : 'Add Keyframe at Current Time'}
            className={`p-1 rounded flex items-center gap-1 text-[10px] px-1.5 font-medium transition ${
              hasKeyframeNow
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'hover:text-white hover:bg-zinc-800 text-zinc-400'
            }`}
          >
            <Key className="w-3 h-3 text-amber-400" />
            <span>Keyframe</span>
          </button>
        </div>
      </div>
    </div>
  );
};
