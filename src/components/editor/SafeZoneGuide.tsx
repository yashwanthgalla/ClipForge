import React from 'react';
import { SafeZoneType } from '../../types/editor';
import { Heart, MessageCircle, Share2, Bookmark, Music2, Disc } from 'lucide-react';

interface SafeZoneGuideProps {
  type: SafeZoneType;
}

export const SafeZoneGuide: React.FC<SafeZoneGuideProps> = ({ type }) => {
  if (type === 'none') return null;

  return (
    <div className="absolute inset-0 pointer-events-none select-none z-10 flex flex-col justify-between p-3 overflow-hidden text-white/70">
      {/* Top Header Safe Zone */}
      <div className="w-full pt-1 pb-2 flex items-center justify-between px-2 bg-gradient-to-b from-black/50 to-transparent">
        <span className="text-[10px] font-bold tracking-wider uppercase bg-black/40 px-2 py-0.5 rounded border border-white/20">
          {type === 'tiktok' ? 'TikTok Safe Zone' : type === 'reels' ? 'Reels Safe Zone' : 'Shorts Safe Zone'}
        </span>
        <span className="text-[10px] text-white/50">Header UI Area</span>
      </div>

      {/* Center Safe Frame Boundary */}
      <div className="flex-1 w-full border border-dashed border-yellow-400/30 rounded-xl relative flex items-center justify-center">
        <span className="text-[11px] font-semibold text-yellow-400/40 uppercase tracking-widest bg-black/30 px-3 py-1 rounded-full border border-yellow-400/20">
          Primary Content Safe Zone
        </span>
      </div>

      {/* Right Side Buttons (Likes, comments, shares) */}
      <div className="absolute right-2 bottom-24 flex flex-col items-center gap-3 z-10">
        <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur flex items-center justify-center border border-white/30">
          <Heart className="w-4 h-4 text-white" />
        </div>
        <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur flex items-center justify-center border border-white/30">
          <MessageCircle className="w-4 h-4 text-white" />
        </div>
        <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur flex items-center justify-center border border-white/30">
          <Bookmark className="w-4 h-4 text-white" />
        </div>
        <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur flex items-center justify-center border border-white/30">
          <Share2 className="w-4 h-4 text-white" />
        </div>
        <div className="w-7 h-7 rounded-full bg-zinc-900 border-2 border-white/40 flex items-center justify-center animate-spin">
          <Disc className="w-4 h-4 text-white/80" />
        </div>
      </div>

      {/* Bottom Caption & Audio Bar Safe Zone */}
      <div className="w-full pt-4 pb-2 px-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex flex-col gap-1.5 pr-14">
        <div className="h-3 w-28 bg-white/30 rounded-full" />
        <div className="h-2.5 w-44 bg-white/20 rounded-full" />
        <div className="flex items-center gap-1 text-[10px] text-white/60">
          <Music2 className="w-3 h-3 text-white/80" />
          <span>Original sound • Alex Rivera</span>
        </div>
      </div>
    </div>
  );
};
