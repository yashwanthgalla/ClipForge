import { CropRect } from './video';

export interface ClipSegment {
  id: string;
  name: string;
  start: number; // in seconds
  end: number; // in seconds
  color: string;
  cropOverride?: CropRect;
}

export interface ThumbnailFrame {
  time: number;
  dataUrl: string;
}

export interface WaveformData {
  peaks: number[];
  duration: number;
}

export interface AudioSettings {
  videoVolume: number; // 0 to 200 (100 is normal)
  isMuted: boolean;
  fadeInDuration: number; // seconds
  fadeOutDuration: number; // seconds
  bgMusicFile?: File;
  bgMusicUrl?: string;
  bgMusicName?: string;
  bgMusicVolume: number; // 0 to 100
  bgMusicStartOffset: number; // seconds
  bgMusicLoop: boolean;
}
