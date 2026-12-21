import { AspectRatioType } from './video';

export type ExportResolution = '720p' | '1080p' | '4k';
export type ExportFps = 24 | 30 | 60;
export type ExportQuality = 'low' | 'medium' | 'high';
export type ExportFormat = 'mp4' | 'webm';

export interface ExportSettings {
  resolution: ExportResolution;
  fps: ExportFps;
  quality: ExportQuality;
  format: ExportFormat;
  aspectRatio: AspectRatioType;
  burnSubtitles: boolean;
  exportMode: 'active_clip' | 'all_clips_combined' | 'all_clips_separate';
}

export interface BatchItem {
  name: string;
  url: string;
}

export interface ExportProgressState {
  isExporting: boolean;
  progress: number; // 0 to 100
  currentFrame?: number;
  totalFrames?: number;
  statusText: string;
  error?: string;
  downloadUrl?: string;
  downloadFileName?: string;
  batchDownloads?: BatchItem[];
}
