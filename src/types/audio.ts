export type AudioMixMode = 'per_clip' | 'continuous';

export interface AudioTrackAsset {
  id: string;
  name: string;
  file?: File;
  duration: number; // seconds
  buffer: AudioBuffer;
  peaks: number[]; // normalized 0..1 amplitude samples across full buffer
  color: string;
  sampleRate: number;
  channels: number;
}

export interface AudioClipItem {
  id: string;
  assetId: string;
  name: string;
  sourceStart: number; // seconds within asset
  sourceEnd: number; // seconds within asset
  volume: number; // 0 to 150 (100 = 1.0x)
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  color: string;
}
