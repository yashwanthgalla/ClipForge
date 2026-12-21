export interface WordTimestamp {
  word: string;
  start: number;
  end: number;
}

export interface SubtitleItem {
  id: string;
  start: number; // seconds
  end: number; // seconds
  text: string;
  words?: WordTimestamp[];
}

export type CaptionPreset = 'classic' | 'bold' | 'karaoke' | 'minimal' | 'social';

export type CaptionPosition = 'bottom' | 'middle' | 'top' | 'custom';

export interface CaptionStyle {
  preset: CaptionPreset;
  fontFamily: string;
  fontSize: number; // in px
  fontWeight: string; // '600' | '700' | '800' | '900'
  textColor: string; // hex
  highlightColor: string; // for karaoke active word
  backgroundColor: string; // hex or rgba
  outlineColor: string; // hex
  outlineWidth: number; // px
  shadowColor: string;
  shadowBlur: number;
  position: CaptionPosition;
  yOffset: number; // percentage from top (e.g. 78% for bottom safe area)
  animation: 'none' | 'pop' | 'fade' | 'karaoke';
  uppercase: boolean;
}
