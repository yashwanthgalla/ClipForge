export type EditorTool =
  | 'media'
  | 'ai-clips'
  | 'captions'
  | 'audio'
  | 'text'
  | 'effects'
  | 'filters';

export type SafeZoneType = 'none' | 'tiktok' | 'reels' | 'shorts';

export interface AIHighlight {
  id: string;
  start: number;
  end: number;
  score: number; // 0 to 100
  title: string;
  category: 'action' | 'speech' | 'climax' | 'scene_change';
}
