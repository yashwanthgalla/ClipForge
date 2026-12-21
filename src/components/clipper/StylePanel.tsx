import { useState } from 'react';
import {
  Check, Crop, Droplets, FlipHorizontal, FlipVertical, Focus, Palette, RectangleHorizontal,
  RotateCcw, RotateCw, SlidersHorizontal, Type,
} from 'lucide-react';
import { normalizeSignedAngle } from '../../utils/videoTransform';
import { useEditorStore } from '../../store/editorStore';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';
import { AVAILABLE_FONTS } from '../text/TextOverlayEditor';
import { filters } from '../../services/ffmpeg/drawFrame';
import { defaultTitle, type Title } from '../../utils/clips';

const frames = [
  ['fill','Crop',Crop], ['blur','Blur',Droplets], ['black','Black',RectangleHorizontal], ['color','Color',Palette],
] as const;
const presets = [
  ['none','Original'], ['vibrant','Vibrant'], ['cinema','Cinema'],
  ['moody','Moody'], ['warm','Warm'], ['bw','B&W'],
] as const;

export function StylePanel({ title, change, image }: {
  title: Title; change: (patch: Partial<Title>) => void; image?: string;
}) {
  const { video, aspectRatio, setAspectRatio, effects, setEffects, crop, setCrop } = useEditorStore();
  const [tab, setTab] = useState<'layout' | 'rotate' | 'text'>('layout');
  if (!video) return null;
  const axis = crop.width < video.width ? 'x' : 'y';
  const room = axis === 'x' ? video.width - crop.width : video.height - crop.height;
  const update = (position: number) => setCrop({ [axis]: position });
  const rotate = (angle: number) => setEffects({ rotation: normalizeSignedAngle(angle) });
  return (
    <aside className="inspector" aria-label="Batch style">
      <div className="inspector-top">
        <h2>Batch style</h2>
        <p>Applies to every clip</p>
      </div>
      <div className="style-tabs" role="group" aria-label="Style controls">
        <button aria-pressed={tab === 'layout'} onClick={() => setTab('layout')}><SlidersHorizontal />Style</button>
        <button aria-pressed={tab === 'rotate'} onClick={() => setTab('rotate')}><RotateCw />Rotate</button>
        <button aria-pressed={tab === 'text'} onClick={() => setTab('text')}><Type />Text</button>
      </div>
      {tab === 'layout' ? <>
        <section>
          <h3>Aspect ratio</h3>
          <div className="choice-grid ratio-grid">
            {(['9:16','1:1','4:5','16:9'] as const).map(r => {
              const value = ASPECT_RATIOS[r].ratio;
              return <button key={r} aria-pressed={aspectRatio === r} onClick={() => setAspectRatio(r)}>
                <span><i style={{ width: Math.min(value * 22, 24), height: Math.min(24 / value, 22) }} /></span>{r}
              </button>;
            })}
          </div>
        </section>
        <section>
          <h3>Framing</h3>
          <div className="choice-grid">
            {frames.map(([id, name, Icon]) => <button key={id} aria-pressed={effects.backgroundMode === id}
              onClick={() => setEffects({ backgroundMode: id })}><Icon />{name}</button>)}
          </div>
          {effects.backgroundMode === 'color' && <label className="inline-row">Background color
            <input type="color" value={effects.backgroundColor} onChange={e => setEffects({ backgroundColor: e.target.value })} />
          </label>}
          {effects.backgroundMode === 'fill' && room > 0 && <div className="crop-pan">
            <span>{effects.rotation ? 'Crop position' : axis === 'x' ? 'Pan horizontally' : 'Pan vertically'}</span>
            <input type="range" aria-label="Crop position" min="0" max={room} value={crop[axis]}
              onChange={e => update(e.target.valueAsNumber)} />
            <button className="icon" title="Center crop" aria-label="Center crop" onClick={() => update(room / 2)}><Focus /></button>
          </div>}
          {room < 2 && effects.rotation % 90 === 0 && effects.backgroundMode !== 'fill' && <p className="field-note">The video already fills this ratio. Choose another ratio to see the background.</p>}
        </section>
        <section>
          <h3>Color filter</h3>
          <div className="presets">
            {presets.map(([id, name]) => <button key={id} aria-pressed={effects.filterPreset === id} onClick={() => setEffects({ filterPreset: id })}>
              <span>{image && <img src={image} alt="" style={{ filter: filters[id] || 'none' }} />}
                {effects.filterPreset === id && <i><Check /></i>}</span>{name}
            </button>)}
          </div>
        </section>
      </> : tab === 'rotate' ? <>
        <section>
          <h3>Rotation</h3>
          <div className="choice-grid turn-grid">
            <button aria-label="Rotate 90° left" onClick={() => rotate(effects.rotation - 90)}><RotateCcw />−90°</button>
            <button aria-label="Rotate 90° right" onClick={() => rotate(effects.rotation + 90)}><RotateCw />+90°</button>
            <button aria-pressed={Math.abs(effects.rotation) === 180}
              onClick={() => rotate(Math.abs(effects.rotation) === 180 ? 0 : 180)}>180°</button>
            <button aria-pressed={!effects.rotation} onClick={() => rotate(0)}>0°</button>
          </div>
          <label className="inline-row">Angle
            <input type="range" min="-180" max="180" step="1" value={effects.rotation}
              aria-label="Custom video rotation angle" onChange={e => rotate(e.target.valueAsNumber)} />
            <output>{effects.rotation}°</output>
          </label>
          <p className="field-note">Rotation recenters the crop. Choose Blur, Black or Color under Style to keep the whole picture in view.</p>
        </section>
        <section>
          <h3>Flip video</h3>
          <div className="choice-grid flip-grid">
            <button aria-label="Flip horizontal" aria-pressed={effects.flipHorizontal}
              onClick={() => setEffects({ flipHorizontal: !effects.flipHorizontal })}><FlipHorizontal />Horizontal</button>
            <button aria-label="Flip vertical" aria-pressed={effects.flipVertical}
              onClick={() => setEffects({ flipVertical: !effects.flipVertical })}><FlipVertical />Vertical</button>
          </div>
          <p className="field-note">Headlines stay upright and readable.</p>
        </section>
        <section>
          <button className="secondary full" disabled={!effects.rotation && !effects.flipHorizontal && !effects.flipVertical}
            onClick={() => setEffects({ rotation: 0, flipHorizontal: false, flipVertical: false })}>
            <RotateCcw />Reset rotation and flips
          </button>
        </section>
      </> : <>
        <section className="text-section">
          <label className="inline-row"><strong>Headline</strong>
            <input type="checkbox" role="switch" checked={title.enabled} onChange={e => change({ enabled: e.target.checked })} />
          </label>
          <input type="text" aria-label="Headline text" placeholder="Add a headline…" maxLength={96} value={title.text}
            onChange={e => change({ text: e.target.value, enabled: true })} />
          <label className="inline-row">Number each part
            <input type="checkbox" role="switch" checked={title.number} onChange={e => change({ number: e.target.checked, enabled: true })} />
          </label>
          <p className="field-note">Part numbers follow the original clip order, including when exporting a range.</p>
        </section>
        <section className="text-section">
          <h3>Typography</h3>
          <select aria-label="Headline font" value={title.fontFamily} onChange={e => change({ fontFamily: e.target.value, enabled: true })}>
            {AVAILABLE_FONTS.map(font => <option key={font.id} value={font.id === "'Inter', sans-serif" ? 'Inter, sans-serif' : font.id}>
              {font.label.split(' (')[0]}</option>)}
          </select>
          <label className="inline-row">Text size <input type="range" min={14} max={68} aria-label="Text size"
            value={title.fontSize} onChange={e => change({ fontSize: e.target.valueAsNumber })} /><output>{title.fontSize}</output>
          </label>
          <label className="inline-row">Text color<input type="color" value={title.color} onChange={e => change({ color: e.target.value })} /></label>
          <label className="inline-row">Dark backdrop<input type="checkbox" role="switch" checked={title.backgroundColor !== 'transparent'}
            onChange={e => change({ backgroundColor: e.target.checked ? defaultTitle.backgroundColor : 'transparent' })} /></label>
        </section>
        <section>
          <h3>Position</h3>
          <div className="position-row choice-grid">
            {['Top','Center','Bottom'].map((name, i) => <button key={name} aria-pressed={title.y === 18+i*32 && title.x === 50}
              onClick={() => change({ x: 50, y: 18 + i*32 })}>{name}</button>)}
          </div>
          <p className="field-note">Drag the headline in the preview to move it. Drag its corner to resize.</p>
        </section>
      </>}
    </aside>
  );
}
