import { useEffect, useRef, type PointerEvent } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { useCaptionsStore } from '../../store/captionsStore';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';
import { drawFrame } from '../../services/ffmpeg/drawFrame';
import type { TextOverlay } from '../../types/video';

type Props = {
  videoElement: HTMLVideoElement | null;
  layers?: TextOverlay[];
  guides?: boolean;
  adjust?: (change: Partial<TextOverlay>) => void;
};

export function PortraitPreview({ videoElement, layers, guides, adjust }: Props) {
  const { aspectRatio, crop, effects, textOverlays } = useEditorStore();
  const { enabled, subtitles, style } = useCaptionsStore();
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { width, height } = ASPECT_RATIOS[aspectRatio];
  const overlays = layers ?? textOverlays;
  const layer = overlays[0];

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !videoElement) return;
    const el = videoElement;
    let frame = 0, disposed = false;
    function paint() {
      if (disposed || el.readyState < 2) return;
      const bounds = drawFrame(ctx!, el, crop, effects, el.currentTime, overlays, enabled ? subtitles : [], style);
      if (box.current && bounds) {
        const percent = (n: number) => n * 100 + '%';
        Object.assign(box.current.style, {
          left: percent(bounds.left), top: percent(bounds.top), width: percent(bounds.width), height: percent(bounds.height),
        });
      }
    }
    function loop() {
      cancelAnimationFrame(frame);
      paint();
      if (!disposed && !el.paused && !el.ended) frame = requestAnimationFrame(loop);
    }
    const events = ['play', 'loadeddata', 'seeked', 'pause'];
    events.forEach(e => el.addEventListener(e, loop));
    loop();
    if (layer) void document.fonts.load(layer.fontWeight + ' 32px ' + layer.fontFamily).then(paint, paint);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      events.forEach(e => el.removeEventListener(e, loop));
    };
  }, [videoElement, crop, effects, overlays, layer, width, height, enabled, subtitles, style]);

  function drag(e: PointerEvent<HTMLDivElement>) {
    if (!layer || !adjust || !canvas.current) return;
    e.preventDefault();
    const node = e.currentTarget;
    const rect = canvas.current.getBoundingClientRect();
    const before = node.getBoundingClientRect();
    const resize = e.target !== node;
    node.setPointerCapture(e.pointerId);
    node.onpointermove = event => {
      const dx = event.clientX - e.clientX, dy = event.clientY - e.clientY;
      const clamp = (n: number, hi = 100, lo = 0) => Math.max(lo, Math.min(hi, n));
      if (resize) {
        const scale = 1 + 2 * (dx * before.width + dy * before.height) / (before.width ** 2 + before.height ** 2);
        adjust({ fontSize: clamp(Math.round(layer.fontSize * scale), 68, 14) });
      } else {
        adjust({
          x: clamp((before.left - rect.left + before.width / 2 + dx) / rect.width * 100),
          y: clamp((before.top - rect.top + before.height / 2 + dy) / rect.height * 100),
        });
      }
    };
    node.onlostpointercapture = () => { node.onpointermove = null; };
  }

  return (
    <div className="canvas-space">
      <div className="canvas-wrap" style={{ aspectRatio: width / height, width: 'min(100cqw, ' + (100 * width / height) + 'cqh)' }}>
        <canvas ref={canvas} width={width} height={height} aria-label="Video preview" />
        {guides && <div className="guide-grid" aria-hidden="true" />}
        {adjust && layer && <div className="move-label" ref={box} onPointerDown={drag} title="Drag to position">
          <i title="Drag to resize" />
        </div>}
      </div>
    </div>
  );
}
