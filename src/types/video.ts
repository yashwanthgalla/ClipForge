export type AspectRatioType = '9:16' | '16:9' | '1:1' | '4:5' | 'custom';

export type BackgroundMode = 'blur' | 'black' | 'fit' | 'fill' | 'color';

export interface VideoMetadata {
  name: string;
  size: number;
  type: string;
  duration: number; // in seconds
  width: number;
  height: number;
  aspectRatio: number;
  fps: number;
  url: string;
  file?: File;
}

export interface CropRect {
  x: number; // in video pixels
  y: number; // in video pixels
  width: number; // in video pixels
  height: number; // in video pixels
  zoom: number; // 1.0 to 3.0
  rotation: number; // 0, 90, 180, 270
}

export interface CropKeyframe {
  id: string;
  time: number;
  crop: CropRect;
}

export interface VideoEffects {
  brightness: number; // -50 to 50 (default 0)
  contrast: number; // -50 to 50 (default 0)
  saturation: number; // -50 to 50 (default 0)
  blur: number; // 0 to 20 px (default 0)
  vignette: number; // 0 to 100% (default 0)
  filterPreset: string; // 'none', 'vibrant', 'cinema', 'moody', 'warm', 'cool', 'bw', 'vintage'
  rotation: number; // angle in degrees (-180 to 180)
  flipHorizontal: boolean;
  flipVertical: boolean;
  backgroundMode: BackgroundMode;
  backgroundColor: string; // hex color for 'color' mode
}

export interface TextOverlay {
  id: string;
  text: string;
  x: number; // percentage 0 - 100
  y: number; // percentage 0 - 100
  fontSize: number; // px
  fontFamily: string;
  fontWeight: string;
  color: string;
  backgroundColor: string;
  padding: number;
  borderRadius: number;
  opacity: number;
  startTime: number;
  endTime: number;
}
