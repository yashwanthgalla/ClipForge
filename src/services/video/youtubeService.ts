export interface YouTubeInfo {
  title: string;
  author: string;
  thumbnailUrl: string;
  videoId: string;
}

/**
 * Extracts YouTube Video ID from any valid YouTube URL (watch, shorts, youtu.be, embed)
 */
export function extractYouTubeId(url: string): string | null {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=|shorts\/)([^#&?]*).*/;
  const match = url.trim().match(regExp);
  return match && match[2].length === 11 ? match[2] : null;
}

/**
 * Loads video for a YouTube or Direct Web URL:
 * - For YouTube links: Calls the local backend endpoint `/api/download-youtube` powered by yt-dlp to download the real video stream (up to 1080p MP4), then creates a native File object.
 * - For Direct URLs (MP4/WebM): Fetches the file directly and returns the File object.
 */
export async function loadWebVideo(
  url: string,
  onProgress?: (status: string) => void
): Promise<{ file: File; name: string; isYouTube: boolean; ytInfo?: YouTubeInfo }> {
  const isYt = !!extractYouTubeId(url) || url.includes('youtube.com') || url.includes('youtu.be');

  if (isYt) {
    if (onProgress) onProgress('Connecting to YouTube & extracting video stream...');

    const apiRes = await fetch(`/api/download-youtube?url=${encodeURIComponent(url.trim())}`);
    const data = await apiRes.json().catch(() => null);

    if (!apiRes.ok || !data || !data.success) {
      const errorMsg =
        data?.error ||
        `Failed to download YouTube video (HTTP ${apiRes.status}). Please check the link or try another video.`;
      throw new Error(errorMsg);
    }

    if (onProgress) onProgress(`Importing "${data.title}" into ClipForge studio...`);

    // Fetch the actual downloaded MP4 video file from the local server
    const videoRes = await fetch(data.fileUrl);
    if (!videoRes.ok) {
      throw new Error(`Failed to load downloaded video file from ${data.fileUrl}`);
    }

    const blob = await videoRes.blob();
    const cleanFileName = data.fileName || `${data.videoId || 'youtube_video'}.mp4`;
    const file = new File([blob], cleanFileName, { type: 'video/mp4' });

    const ytInfo: YouTubeInfo = {
      title: data.title,
      author: 'YouTube',
      thumbnailUrl: data.videoId
        ? `https://i.ytimg.com/vi/${data.videoId}/hqdefault.jpg`
        : '',
      videoId: data.videoId || 'unknown',
    };

    return { file, name: data.title, isYouTube: true, ytInfo };
  } else {
    // Direct Video URL (MP4, WebM)
    if (onProgress) onProgress('Downloading video from URL...');
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to download video from URL: HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const urlParts = url.split('/');
    const rawName = urlParts[urlParts.length - 1].split('?')[0] || 'web_video.mp4';
    const fileName =
      rawName.endsWith('.mp4') || rawName.endsWith('.webm') ? rawName : `${rawName}.mp4`;
    const file = new File([blob], fileName, { type: blob.type || 'video/mp4' });

    return { file, name: fileName, isYouTube: false };
  }
}
