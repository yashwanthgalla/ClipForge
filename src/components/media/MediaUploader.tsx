import React, { useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  Film,
  AlertCircle,
  PlayCircle,
  ArrowRight,
  Scissors,
  Video,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { extractVideoMetadata } from '../../services/video/metadataService';
import { generateThumbnails } from '../../services/video/thumbnailService';
import { extractWaveform } from '../../services/video/waveformService';
import { createDemoVideoBlob } from '../../utils/sampleVideo';
import { isYouTubeLink, loadWebVideo, localImporter } from '../../services/video/youtubeService';

export const MediaUploader: React.FC = () => {
  const { setVideo, setIsProcessingAI, aiStatusText } = useEditorStore();
  const { resetTimeline, setThumbnails, setWaveform } = useTimelineStore();

  const [activeTab, setActiveTab] = useState<'local' | 'youtube'>('local');
  const [urlInput, setUrlInput] = useState('');
  const [quality, setQuality] = useState(1080);
  const importRef = useRef<AbortController | null>(null);
  const youtube = isYouTubeLink(urlInput);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processVideoFile = async (
    file: File | Blob,
    customName?: string,
    signal?: AbortSignal
  ) => {
    setIsLoading(true);
    setErrorMessage(null);
    setIsProcessingAI(true, 'Analyzing video & generating frames...');

    try {
      const meta = await extractVideoMetadata(file, customName, {
        signal, maxDuration: activeTab === 'youtube' ? 3 * 3600 : undefined,
      });
      // BatchClipperStudio builds the complete 30-second sequence from the actual duration.
      resetTimeline(meta.duration);
      setVideo(meta);

      // Background thumbnail & waveform generation
      generateThumbnails(meta.url, meta.duration)
        .then((frames) => { if (useEditorStore.getState().video?.url === meta.url) setThumbnails(frames); })
        .catch(console.error);

      extractWaveform(file)
        .then((wf) => { if (useEditorStore.getState().video?.url === meta.url) setWaveform(wf); })
        .catch(console.error);

      setIsProcessingAI(false);
    } catch (err: unknown) {
      if (!signal?.aborted) setErrorMessage((err as Error)?.message || 'Failed to process video file.');
      setIsProcessingAI(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processVideoFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processVideoFile(file);
    }
  };

  const handleLoadDemo = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setIsProcessingAI(true, 'Generating demo video for testing...');
    try {
      const { file } = await createDemoVideoBlob();
      await processVideoFile(file);
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || 'Failed to generate demo video.');
      setIsProcessingAI(false);
      setIsLoading(false);
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || isLoading || importRef.current) return;
    const controller = new AbortController();
    importRef.current = controller;
    setIsLoading(true);
    setErrorMessage(null);
    setIsProcessingAI(true, 'Connecting to video host');
    try {
      const { file, name } = await loadWebVideo(
        urlInput.trim(), status => setIsProcessingAI(true, status), controller.signal, quality
      );
      await processVideoFile(file, name, controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not import this link.');
      }
    } finally {
      importRef.current = null;
      setIsProcessingAI(false);
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-start p-4 sm:p-6 bg-zinc-950/60 select-none overflow-y-auto">
      <div className="w-full max-w-2xl flex flex-col items-center my-auto">
        {/* Top Mode Tabs: Local Upload vs YouTube URL */}
        <div className="flex items-center gap-2 p-1 rounded-xl bg-zinc-900 border border-zinc-800 mb-5 shadow-lg">
          <button
            disabled={isLoading}
            onClick={() => { setActiveTab('local'); setErrorMessage(null); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
              activeTab === 'local'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Local Video File</span>
          </button>

          <button
            disabled={isLoading}
            onClick={() => { setActiveTab('youtube'); setErrorMessage(null); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
              activeTab === 'youtube'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Video className="w-4 h-4 text-rose-400" />
            <span>YouTube & Web Link</span>
          </button>
        </div>

        {/* Tab 1: Local File Upload */}
        {activeTab === 'local' && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`w-full border-2 border-dashed rounded-2xl p-8 flex flex-col items-center text-center transition-all duration-200 ${
              isDragging
                ? 'border-purple-500 bg-purple-500/10 scale-[1.01]'
                : 'border-zinc-800 bg-zinc-900/40 hover:border-zinc-700 hover:bg-zinc-900/60'
            }`}
          >
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-600/30 to-indigo-600/30 border border-purple-500/30 flex items-center justify-center mb-4 shadow-inner">
              <Upload className="w-8 h-8 text-purple-400 animate-bounce" />
            </div>

            <h2 className="text-xl font-bold text-white mb-1.5">Upload Local Video</h2>
            <p className="text-sm text-zinc-400 max-w-md mb-6 leading-relaxed">
              Select any MP4, MOV, or WebM from your device. It will automatically be reframed
              and cut into shorts ready for export.
            </p>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="video/mp4,video/webm,video/quicktime,video/mov,video/*"
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/25 transition disabled:opacity-50"
              >
                <Film className="w-4 h-4" />
                <span>Browse Files</span>
              </button>

              <button
                onClick={handleLoadDemo}
                disabled={isLoading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700/80 shadow-md transition disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span>Try Demo Video</span>
              </button>
            </div>

            <div className="flex items-center gap-3 mt-6 pt-5 border-t border-zinc-800/80 text-xs text-zinc-500">
              <span>Supports MP4, MOV, WebM</span>
              <span>•</span>
              <span>100% In-Browser</span>
              <span>•</span>
              <span>Instant Auto-Cut</span>
            </div>
          </div>
        )}

        {/* Tab 2: YouTube / Web Link Import */}
        {activeTab === 'youtube' && (
          <div className="w-full border-2 border-zinc-800 bg-zinc-900/40 rounded-2xl p-8 flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-rose-600/30 to-purple-600/30 border border-rose-500/30 flex items-center justify-center mb-4 shadow-inner">
              <Video className="w-8 h-8 text-rose-400" />
            </div>

            <h2 className="text-xl font-bold text-white mb-1.5">Import a video link</h2>
            <p className="text-sm text-zinc-400 max-w-md mb-6 leading-relaxed">
              {localImporter
                ? 'Paste a YouTube video or a direct MP4, WebM or MOV link. The video opens in the editor as 30-second shorts.'
                : 'Paste a direct MP4, WebM or MOV link that allows browser access. YouTube imports need the local app.'}
            </p>

            <form onSubmit={handleUrlSubmit} className="w-full max-w-lg flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 min-w-0 relative">
                  <input
                    type="url"
                    value={urlInput}
                    disabled={isLoading}
                    aria-label="Video URL"
                    autoComplete="off"
                    onChange={(e) => { setUrlInput(e.target.value); setErrorMessage(null); }}
                    placeholder={localImporter ? 'YouTube or direct video URL' : 'https://example.com/video.mp4'}
                    required
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading || !urlInput.trim() || (youtube && !localImporter)}
                  className="px-5 py-2.5 rounded-xl font-semibold text-sm bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center gap-1.5 shadow-lg shadow-purple-600/25 transition disabled:opacity-50 shrink-0"
                >
                  <span>Import & Cut</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {youtube && localImporter && (
                <label className="flex gap-2 items-center justify-center text-xs text-zinc-300">
                  Maximum quality
                  <select className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5"
                    disabled={isLoading} value={quality} onChange={e => setQuality(Number(e.target.value))}>
                    <option value={1080}>1080p</option>
                    <option value={720}>720p</option>
                    <option value={360}>360p</option>
                  </select>
                </label>
              )}
              <p className="text-xs leading-relaxed text-zinc-400">
                {youtube && !localImporter
                  ? 'Start ClipForge locally with pnpm dev or upload your original file.'
                  : 'Use videos you have permission to download. Up to 3 hours and 6 GiB.'}
              </p>
            </form>
          </div>
        )}

        {/* Loading state indicator */}
        {isLoading && (
          <div className="mt-5 w-full flex items-center justify-center gap-3 px-5 py-3 rounded-xl bg-purple-950/60 border border-purple-800/60 text-purple-200 text-xs">
            <div className="w-4 h-4 border-2 border-purple-400/30 border-t-purple-400 rounded-full animate-spin shrink-0" />
            <span role="status" className="font-medium">
              {aiStatusText || 'Reading video details…'}
            </span>
            {activeTab === 'youtube' && (
              <button type="button" onClick={() => importRef.current?.abort()}
                className="ml-auto rounded-lg px-3 py-1.5 bg-zinc-950/60 hover:bg-zinc-800 text-white">
                Cancel
              </button>
            )}
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div className="mt-5 w-full flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <div role="alert" className="break-words min-w-0">
              {errorMessage}
              {activeTab === 'youtube' && youtube && (
                <p className="mt-1 text-zinc-200">
                  For your own uploads, download a copy from{' '}
                  <a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer"
                    className="underline">YouTube Studio</a>.
                </p>
              )}
            </div>
            {activeTab === 'youtube' && (
              <button type="button" onClick={() => { setActiveTab('local'); setErrorMessage(null); }}
                className="ml-auto underline shrink-0">Upload file</button>
            )}
          </div>
        )}

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full mt-6">
          <div className="p-3.5 rounded-xl bg-zinc-900/30 border border-zinc-800/60 flex items-start gap-2.5">
            <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400 shrink-0">
              <Scissors className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-200">1-Click Auto-Cut</h4>
              <p className="text-[11px] text-zinc-400">Instantly splits long video into ready-to-post shorts.</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-900/30 border border-zinc-800/60 flex items-start gap-2.5">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 shrink-0">
              <PlayCircle className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-200">Smart 9:16 Framing</h4>
              <p className="text-[11px] text-zinc-400">Subject centering, blurred background & custom fonts.</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-900/30 border border-zinc-800/60 flex items-start gap-2.5">
            <div className="p-1.5 rounded-lg bg-pink-500/10 text-pink-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-200">Batch MP4 Export</h4>
              <p className="text-[11px] text-zinc-400">Download all cut shorts at once directly in browser.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
