import { useState } from 'react';
import {
  ArrowUpFromLine,
  Check,
  Crop,
  Droplets,
  FlipHorizontal,
  FlipVertical,
  Focus,
  Music,
  Palette,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Type,
} from 'lucide-react';
import { normalizeSignedAngle } from '../../utils/videoTransform';
import { useEditorStore } from '../../store/editorStore';
import { useAudioTracksStore } from '../../store/audioTracksStore';
import { ASPECT_RATIOS } from '../../utils/aspectRatioUtils';
import { AVAILABLE_FONTS } from '../text/TextOverlayEditor';
import { filters } from '../../services/ffmpeg/drawFrame';
import { defaultTitle, partLabel, type Title } from '../../utils/clips';
import { AudioStudioPanel } from './AudioStudioPanel';

const RATIOS = [
  { id: '9:16', label: '9:16', hint: 'Shorts' },
  { id: '1:1', label: '1:1', hint: 'Square' },
  { id: '4:5', label: '4:5', hint: 'Feed' },
  { id: '16:9', label: '16:9', hint: 'Wide' },
] as const;

const FRAMES = [
  ['fill', 'Crop', Crop],
  ['blur', 'Blur', Droplets],
  ['black', 'Black', RectangleHorizontal],
  ['color', 'Color', Palette],
] as const;

const PRESETS = [
  ['none', 'Original'],
  ['vibrant', 'Vibrant'],
  ['cinema', 'Cinema'],
  ['moody', 'Moody'],
  ['warm', 'Warm'],
  ['bw', 'B&W'],
] as const;

const COLOR_SWATCHES = ['#ffffff', '#facc15', '#38bdf8', '#f472b6', '#4ade80', '#111116'];

export function StylePanel({
  title,
  change,
  image,
  clipCount,
  activeNumber,
  onExport,
}: {
  title: Title;
  change: (patch: Partial<Title>) => void;
  image?: string;
  clipCount: number;
  activeNumber: number;
  onExport: () => void;
}) {
  const { video, aspectRatio, setAspectRatio, effects, setEffects, crop, setCrop } = useEditorStore();
  const audioClipCount = useAudioTracksStore(s => s.clips.length);
  const [tab, setTab] = useState<'frame' | 'text' | 'audio'>('frame');

  if (!video) return null;

  const axis = crop.width < video.width ? 'x' : 'y';
  const room = axis === 'x' ? video.width - crop.width : video.height - crop.height;
  const updatePan = (position: number) => setCrop({ [axis]: position });
  const rotate = (angle: number) => setEffects({ rotation: normalizeSignedAngle(angle) });
  const hasTransform = Boolean(effects.rotation || effects.flipHorizontal || effects.flipVertical);
  const liveLabel = partLabel(title.text, title.number, activeNumber);

  return (
    <aside className="inspector" aria-label="Batch style">
      <div className="inspector-header">
        <div className="inspector-top">
          <h2>Style &amp; framing</h2>
          <p>Applies to all {clipCount} clips</p>
        </div>
        <div className="style-tabs three-tabs" role="group" aria-label="Style controls">
          <button aria-pressed={tab === 'frame'} onClick={() => setTab('frame')}>
            <SlidersHorizontal />
            Frame
          </button>
          <button aria-pressed={tab === 'text'} onClick={() => setTab('text')}>
            <Type />
            Text
          </button>
          <button aria-pressed={tab === 'audio'} onClick={() => setTab('audio')}>
            <Music />
            Audio
            {audioClipCount > 0 && <span className="tab-count">{audioClipCount}</span>}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        {tab === 'audio' ? (
          <AudioStudioPanel />
        ) : tab === 'frame' ? (
          <>
            <section>
              <div className="section-head">
                <h3>Aspect ratio</h3>
              </div>
              <div className="choice-grid ratio-grid">
                {RATIOS.map(r => {
                  const value = ASPECT_RATIOS[r.id].ratio;
                  return (
                    <button
                      key={r.id}
                      aria-pressed={aspectRatio === r.id}
                      onClick={() => setAspectRatio(r.id)}
                    >
                      <span>
                        <i
                          style={{
                            width: Math.min(value * 20, 24),
                            height: Math.min(22 / value, 21),
                          }}
                        />
                      </span>
                      <strong>{r.label}</strong>
                      <small>{r.hint}</small>
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <div className="section-head">
                <h3>Framing</h3>
              </div>
              <div className="choice-grid">
                {FRAMES.map(([id, name, Icon]) => (
                  <button
                    key={id}
                    aria-pressed={effects.backgroundMode === id}
                    onClick={() => setEffects({ backgroundMode: id })}
                  >
                    <Icon />
                    {name}
                  </button>
                ))}
              </div>

              {effects.backgroundMode === 'color' && (
                <label className="inline-row">
                  Background color
                  <input
                    type="color"
                    value={effects.backgroundColor}
                    onChange={e => setEffects({ backgroundColor: e.target.value })}
                  />
                </label>
              )}

              <div className="slider-row">
                <span>Zoom</span>
                <input
                  type="range"
                  aria-label="Video zoom"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={crop.zoom || 1}
                  onChange={e => setCrop({ zoom: e.target.valueAsNumber })}
                />
                <output>{(crop.zoom || 1).toFixed(2)}×</output>
              </div>

              {effects.backgroundMode === 'fill' && room > 0 && (
                <div className="slider-row">
                  <span>{axis === 'x' ? 'Pan X' : 'Pan Y'}</span>
                  <input
                    type="range"
                    aria-label="Crop position"
                    min="0"
                    max={room}
                    value={crop[axis]}
                    onChange={e => updatePan(e.target.valueAsNumber)}
                  />
                  <button
                    className="icon"
                    style={{ width: 28, height: 28 }}
                    title="Center crop"
                    aria-label="Center crop"
                    onClick={() => updatePan(room / 2)}
                  >
                    <Focus style={{ width: 14, height: 14 }} />
                  </button>
                </div>
              )}
            </section>

            <section>
              <div className="section-head">
                <h3>Rotate &amp; flip</h3>
                {hasTransform && (
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() =>
                      setEffects({ rotation: 0, flipHorizontal: false, flipVertical: false })
                    }
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="choice-grid turn-grid">
                <button
                  aria-label="Rotate 90° left"
                  onClick={() => rotate(effects.rotation - 90)}
                >
                  <RotateCcw style={{ width: 14, height: 14 }} />
                  −90°
                </button>
                <button
                  aria-label="Rotate 90° right"
                  onClick={() => rotate(effects.rotation + 90)}
                >
                  <RotateCw style={{ width: 14, height: 14 }} />
                  +90°
                </button>
                <button
                  aria-pressed={Math.abs(effects.rotation) === 180}
                  onClick={() => rotate(Math.abs(effects.rotation) === 180 ? 0 : 180)}
                >
                  180°
                </button>
                <button aria-pressed={!effects.rotation} onClick={() => rotate(0)}>
                  0°
                </button>
              </div>

              <div className="choice-grid flip-grid">
                <button
                  aria-label="Flip horizontal"
                  aria-pressed={effects.flipHorizontal}
                  onClick={() => setEffects({ flipHorizontal: !effects.flipHorizontal })}
                >
                  <FlipHorizontal style={{ width: 15, height: 15 }} />
                  Flip horizontal
                </button>
                <button
                  aria-label="Flip vertical"
                  aria-pressed={effects.flipVertical}
                  onClick={() => setEffects({ flipVertical: !effects.flipVertical })}
                >
                  <FlipVertical style={{ width: 15, height: 15 }} />
                  Flip vertical
                </button>
              </div>

              <div className="slider-row">
                <span>Angle</span>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  value={effects.rotation}
                  aria-label="Custom video rotation angle"
                  onChange={e => rotate(e.target.valueAsNumber)}
                />
                <output>{effects.rotation}°</output>
              </div>
            </section>

            <section>
              <div className="section-head">
                <h3>Color filter</h3>
              </div>
              <div className="presets">
                {PRESETS.map(([id, name]) => (
                  <button
                    key={id}
                    aria-pressed={effects.filterPreset === id}
                    onClick={() => setEffects({ filterPreset: id })}
                  >
                    <span>
                      {image && (
                        <img
                          src={image}
                          alt=""
                          style={{ filter: filters[id] || 'none' }}
                        />
                      )}
                      {effects.filterPreset === id && (
                        <i>
                          <Check />
                        </i>
                      )}
                    </span>
                    {name}
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            <section>
              <div className="section-head">
                <h3>Headline</h3>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Enable headline"
                  checked={title.enabled}
                  onChange={e => change({ enabled: e.target.checked })}
                />
              </div>
              <input
                type="text"
                aria-label="Headline text"
                placeholder="e.g. MUST WATCH"
                maxLength={96}
                value={title.text}
                onChange={e => change({ text: e.target.value, enabled: true })}
              />
              <label className="inline-row">
                Auto-number parts (PART 1, PART 2…)
                <input
                  type="checkbox"
                  role="switch"
                  checked={title.number}
                  onChange={e => change({ number: e.target.checked, enabled: true })}
                />
              </label>
              {title.enabled && liveLabel && (
                <div className="preview-chip">
                  <span>Clip {activeNumber}:</span>
                  <strong>{liveLabel}</strong>
                </div>
              )}
            </section>

            <section>
              <div className="section-head">
                <h3>Font</h3>
              </div>
              <div className="font-grid">
                {AVAILABLE_FONTS.map(font => {
                  const value = font.id === "'Inter', sans-serif" ? 'Inter, sans-serif' : font.id;
                  const shortName = font.label.split(' (')[0];
                  return (
                    <button
                      key={font.id}
                      type="button"
                      className="font-card"
                      aria-pressed={title.fontFamily === value}
                      onClick={() => change({ fontFamily: value, enabled: true })}
                    >
                      <span
                        className="font-sample"
                        style={{ fontFamily: value, fontWeight: value.includes('Bebas') ? 400 : 700 }}
                      >
                        Abc 123
                      </span>
                      <span className="font-name">{shortName}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <div className="section-head">
                <h3>Appearance</h3>
              </div>
              <div className="slider-row" style={{ marginTop: 0 }}>
                <span>Text size</span>
                <input
                  type="range"
                  min={14}
                  max={68}
                  aria-label="Text size"
                  value={title.fontSize}
                  onChange={e => change({ fontSize: e.target.valueAsNumber, enabled: true })}
                />
                <output>{title.fontSize}px</output>
              </div>
              <div className="inline-row">
                <span>Text color</span>
                <div className="swatch-row">
                  {COLOR_SWATCHES.map(hex => (
                    <button
                      key={hex}
                      type="button"
                      className="swatch"
                      aria-label={'Color ' + hex}
                      aria-pressed={title.color.toLowerCase() === hex}
                      style={{ background: hex }}
                      onClick={() => change({ color: hex, enabled: true })}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom text color"
                    value={title.color}
                    onChange={e => change({ color: e.target.value, enabled: true })}
                  />
                </div>
              </div>
              <label className="inline-row">
                Dark backdrop box
                <input
                  type="checkbox"
                  role="switch"
                  checked={title.backgroundColor !== 'transparent'}
                  onChange={e =>
                    change({
                      backgroundColor: e.target.checked
                        ? defaultTitle.backgroundColor
                        : 'transparent',
                    })
                  }
                />
              </label>
            </section>

            <section>
              <div className="section-head">
                <h3>Position</h3>
              </div>
              <div className="position-row choice-grid">
                {['Top', 'Center', 'Bottom'].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={title.y === 18 + i * 32 && title.x === 50}
                    onClick={() => change({ x: 50, y: 18 + i * 32, enabled: true })}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <p className="field-note">
                Drag the headline directly on the preview to position it (snaps to center). Drag the corner dot to resize.
              </p>
            </section>
          </>
        )}
      </div>

      <div className="inspector-footer">
        <button className="primary full" onClick={onExport}>
          <ArrowUpFromLine />
          Export {clipCount} {clipCount === 1 ? 'clip' : 'clips'}
        </button>
        <div className="inspector-summary">
          <span>{aspectRatio}</span>
          <span>·</span>
          <span>{effects.backgroundMode}</span>
          <span>·</span>
          <span>{effects.rotation}°</span>
          {audioClipCount > 0 && (
            <>
              <span>·</span>
              <span>{audioClipCount} {audioClipCount === 1 ? 'song' : 'songs'}</span>
            </>
          )}
          <span>·</span>
          <span>30s cuts</span>
        </div>
      </div>
    </aside>
  );
}
