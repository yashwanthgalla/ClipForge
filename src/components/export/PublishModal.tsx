import { useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  LoaderCircle,
  Share2,
  Upload,
  Video,
} from 'lucide-react';
import { Dialog } from '../layout/Chrome';
import { useEditorStore } from '../../store/editorStore';
import { useTimelineStore } from '../../store/timelineStore';
import { triggerDownload } from '../../services/ffmpeg/ffmpegService';
import {
  canShareFileNatively,
  publishInstagramReel,
  requestGoogleUploadToken,
  shareFileNatively,
  uploadToYouTube,
  type YouTubePrivacy,
} from '../../services/publish/socialPublish';
import type { BatchItem } from '../../types/export';

const ENV_GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';

export function PublishModal({
  files,
  dismiss,
  onNeedExport,
}: {
  files: BatchItem[];
  dismiss: () => void;
  onNeedExport?: () => void;
}) {
  const { video } = useEditorStore();
  const { segments, activeSegmentId } = useTimelineStore();
  const activeClip = segments.find(s => s.id === activeSegmentId) || segments[0];

  const baseTitle = (video?.name || 'ClipForge Short').replace(/\.[^/.]+$/, '');
  const [platform, setPlatform] = useState<'youtube' | 'instagram'>('youtube');
  const [selectedUrl, setSelectedUrl] = useState(files[0]?.url || '');
  const [title, setTitle] = useState(`${baseTitle} – ${activeClip?.name || 'Short'}`.slice(0, 100));
  const [caption, setCaption] = useState(`${baseTitle} #Shorts #Reels #Viral`);
  const [copied, setCopied] = useState(false);

  // Official YouTube API state
  const [googleClientId, setGoogleClientId] = useState(ENV_GOOGLE_CLIENT_ID);
  const [ytPrivacy, setYtPrivacy] = useState<YouTubePrivacy>('private');
  const [ytBusy, setYtBusy] = useState(false);
  const [ytProgress, setYtProgress] = useState(0);
  const [ytStatus, setYtStatus] = useState('');
  const [ytError, setYtError] = useState('');
  const [ytResultUrl, setYtResultUrl] = useState('');

  // Official Instagram Graph API state
  const [igUserId, setIgUserId] = useState('');
  const [igToken, setIgToken] = useState('');
  const [igVideoUrl, setIgVideoUrl] = useState('');
  const [igBusy, setIgBusy] = useState(false);
  const [igStatus, setIgStatus] = useState('');
  const [igError, setIgError] = useState('');
  const [igDone, setIgDone] = useState('');

  const selectedFile = files.find(f => f.url === selectedUrl) || files[0];
  const busy = ytBusy || igBusy;

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function getSelectedFileObject(): Promise<File | null> {
    if (!selectedFile) return null;
    const res = await fetch(selectedFile.url);
    const blob = await res.blob();
    return new File([blob], selectedFile.name, { type: blob.type || 'video/mp4' });
  }

  async function handleQuickOpen(targetUrl: string) {
    await copyText(`${title}\n\n${caption}`);
    if (selectedFile) triggerDownload(selectedFile.url, selectedFile.name);
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  }

  async function handleNativeShare() {
    const file = await getSelectedFileObject();
    if (!file) return;
    if (!canShareFileNatively(file)) {
      await handleQuickOpen(
        platform === 'youtube' ? 'https://studio.youtube.com/' : 'https://www.instagram.com/'
      );
      return;
    }
    try {
      await shareFileNatively(file, title, caption);
    } catch {
      // user cancelled share sheet
    }
  }

  async function handleYouTubeApiUpload() {
    setYtError('');
    setYtResultUrl('');
    if (!selectedFile) {
      setYtError('Export a clip first so there is a rendered video to upload.');
      return;
    }
    setYtBusy(true);
    setYtProgress(0);
    setYtStatus('Authorizing with Google…');
    try {
      const token = await requestGoogleUploadToken(googleClientId);
      setYtStatus('Uploading to YouTube Shorts…');
      const res = await fetch(selectedFile.url);
      const blob = await res.blob();
      const uploaded = await uploadToYouTube({
        blob,
        title,
        description: caption,
        privacy: ytPrivacy,
        accessToken: token,
        onProgress: p => setYtProgress(p),
      });
      setYtResultUrl(uploaded.shortsUrl);
      setYtStatus('Uploaded to YouTube!');
    } catch (err) {
      setYtError(err instanceof Error ? err.message : 'YouTube upload failed.');
      setYtStatus('');
    } finally {
      setYtBusy(false);
    }
  }

  async function handleInstagramPublish() {
    setIgError('');
    setIgDone('');
    setIgBusy(true);
    setIgStatus('Connecting to Instagram Graph API…');
    try {
      const res = await publishInstagramReel({
        igUserId,
        accessToken: igToken,
        videoUrl: igVideoUrl,
        caption: `${title}\n\n${caption}`,
        onStatus: msg => setIgStatus(msg),
      });
      setIgDone(`Published! Media ID: ${res.mediaId}`);
      setIgStatus('');
    } catch (err) {
      setIgError(err instanceof Error ? err.message : 'Instagram publish failed.');
      setIgStatus('');
    } finally {
      setIgBusy(false);
    }
  }

  return (
    <Dialog title="Post to YouTube & Instagram" dismiss={dismiss} busy={busy}>
      <div className="publish-shell">
        <div className="style-tabs" role="group" aria-label="Target platform">
          <button
            type="button"
            aria-pressed={platform === 'youtube'}
            onClick={() => setPlatform('youtube')}
          >
            <Video />
            YouTube Shorts
          </button>
          <button
            type="button"
            aria-pressed={platform === 'instagram'}
            onClick={() => setPlatform('instagram')}
          >
            <Camera />
            Instagram Reels
          </button>
        </div>

        {/* Clip picker or prompt to render */}
        {files.length > 0 ? (
          <label className="publish-field">
            <span>Rendered clip</span>
            <select value={selectedFile?.url || ''} onChange={e => setSelectedUrl(e.target.value)}>
              {files.map(f => (
                <option key={f.url} value={f.url}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="publish-callout">
            <p>
              Export a clip first so you can upload or share the rendered video file.
            </p>
            {onNeedExport && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  dismiss();
                  onNeedExport();
                }}
              >
                <Download />
                Export clip first
              </button>
            )}
          </div>
        )}

        {/* Shared Title & Caption */}
        <label className="publish-field">
          <span>Title</span>
          <input
            type="text"
            maxLength={100}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Catchy short title…"
          />
        </label>

        <label className="publish-field">
          <div className="inline-row" style={{ margin: 0 }}>
            <span>Caption &amp; hashtags</span>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => void copyText(`${title}\n\n${caption}`)}
            >
              {copied ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Check style={{ width: 12, height: 12 }} /> Copied
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Copy style={{ width: 12, height: 12 }} /> Copy text
                </span>
              )}
            </button>
          </div>
          <textarea
            rows={2}
            value={caption}
            onChange={e => setCaption(e.target.value)}
            placeholder="Add description & #Shorts #Reels…"
            className="publish-textarea"
          />
        </label>

        {platform === 'youtube' ? (
          <div className="publish-section">
            <div className="publish-quick">
              <button
                type="button"
                className="primary full"
                disabled={busy}
                onClick={() => void handleQuickOpen('https://studio.youtube.com/')}
              >
                <ExternalLink />
                Copy caption, save clip &amp; open YouTube Studio
              </button>
            </div>

            <div className="publish-divider">
              <span>or upload directly via YouTube Data API v3</span>
            </div>

            <label className="publish-field">
              <span>Google OAuth 2.0 Client ID</span>
              <input
                type="text"
                value={googleClientId}
                onChange={e => setGoogleClientId(e.target.value)}
                placeholder="xxxxxxxx.apps.googleusercontent.com"
              />
            </label>

            <label className="publish-field">
              <span>Visibility</span>
              <select
                value={ytPrivacy}
                onChange={e => setYtPrivacy(e.target.value as YouTubePrivacy)}
              >
                <option value="private">Private (recommended for test apps)</option>
                <option value="unlisted">Unlisted</option>
                <option value="public">Public</option>
              </select>
            </label>

            {ytBusy && (
              <div className="export-live">
                <div className="inline-row">
                  <span>{ytStatus}</span>
                  <strong>{ytProgress}%</strong>
                </div>
                <progress max={100} value={ytProgress} />
              </div>
            )}

            {ytError && (
              <div className="notice" role="alert">
                <AlertCircle />
                <div>{ytError}</div>
              </div>
            )}

            {ytResultUrl && (
              <div className="publish-success">
                <CheckCircle2 />
                <div>
                  <strong>Uploaded to YouTube!</strong>
                  <a href={ytResultUrl} target="_blank" rel="noopener noreferrer">
                    {ytResultUrl}
                  </a>
                </div>
              </div>
            )}

            <button
              type="button"
              className="secondary full"
              disabled={ytBusy || !selectedFile || !googleClientId.trim()}
              onClick={() => void handleYouTubeApiUpload()}
            >
              {ytBusy ? <LoaderCircle className="spinning" /> : <Upload />}
              {ytBusy ? 'Uploading…' : 'Sign in with Google & upload directly'}
            </button>
            <p className="field-note">
              Needs a Google Cloud OAuth Client ID with YouTube Data API v3 enabled and your origin authorized. Tokens stay only in this browser tab.
            </p>
          </div>
        ) : (
          <div className="publish-section">
            <div className="publish-quick" style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="primary full"
                disabled={busy}
                onClick={() => void handleQuickOpen('https://www.instagram.com/')}
              >
                <ExternalLink />
                Copy caption, save clip &amp; open Instagram
              </button>
              {selectedFile && (
                <button
                  type="button"
                  className="secondary full"
                  disabled={busy}
                  onClick={() => void handleNativeShare()}
                >
                  <Share2 />
                  Share video via device share sheet
                </button>
              )}
            </div>

            <div className="publish-divider">
              <span>or publish via Instagram Graph API</span>
            </div>

            <div className="field-pair">
              <label className="publish-field">
                <span>IG Account ID</span>
                <input
                  type="text"
                  value={igUserId}
                  onChange={e => setIgUserId(e.target.value)}
                  placeholder="1784140..."
                />
              </label>
              <label className="publish-field">
                <span>Access Token</span>
                <input
                  type="password"
                  value={igToken}
                  onChange={e => setIgToken(e.target.value)}
                  placeholder="EAAG..."
                />
              </label>
            </div>

            <label className="publish-field">
              <span>Public HTTPS video URL</span>
              <input
                type="url"
                value={igVideoUrl}
                onChange={e => setIgVideoUrl(e.target.value)}
                placeholder="https://your-host.com/clip.mp4"
              />
            </label>

            {igBusy && (
              <div className="inline-row" style={{ fontSize: 12, color: 'var(--soft)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <LoaderCircle className="spinning" />
                  {igStatus}
                </span>
              </div>
            )}

            {igError && (
              <div className="notice" role="alert">
                <AlertCircle />
                <div>{igError}</div>
              </div>
            )}

            {igDone && (
              <div className="publish-success">
                <CheckCircle2 />
                <div>
                  <strong>{igDone}</strong>
                </div>
              </div>
            )}

            <button
              type="button"
              className="secondary full"
              disabled={igBusy || !igUserId.trim() || !igToken.trim() || !igVideoUrl.trim()}
              onClick={() => void handleInstagramPublish()}
            >
              {igBusy ? <LoaderCircle className="spinning" /> : <Upload />}
              {igBusy ? 'Publishing…' : 'Publish Reel via Meta API'}
            </button>
            <p className="field-note">
              Meta&apos;s Graph API requires a Business/Creator account and a public HTTPS video URL (it does not accept direct local file uploads from the browser).
            </p>
          </div>
        )}
      </div>
    </Dialog>
  );
}
