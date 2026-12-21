import React from 'react';
import { useEditorStore } from './store/editorStore';
import { MediaUploader } from './components/media/MediaUploader';
import { BatchClipperStudio } from './components/clipper/BatchClipperStudio';
import { ExportModal } from './components/export/ExportModal';

export function App() {
  const { video } = useEditorStore();

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-zinc-950 text-white font-sans select-none">
      {/* If no video is imported, show the Clean Video & YouTube Uploader */}
      {!video ? (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Header */}
          <header className="h-14 bg-zinc-950 border-b border-zinc-800 px-6 flex items-center justify-between z-30 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 via-indigo-600 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
                <span className="text-base font-bold text-white">⚡</span>
              </div>
              <div>
                <span className="font-bold text-base tracking-tight text-white flex items-center gap-2">
                  ClipForge
                  <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                    Auto 30s Shorts Clipper
                  </span>
                </span>
              </div>
            </div>
          </header>

          <MediaUploader />
        </div>
      ) : (
        /* Once video is uploaded, jump straight into the automated 30s Batch Clipper */
        <BatchClipperStudio />
      )}

      {/* 1-Click Batch Export Modal */}
      <ExportModal />
    </div>
  );
}

export default App;
