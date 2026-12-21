export type YouTubePrivacy = 'private' | 'unlisted' | 'public';

interface GoogleTokenClient {
  requestAccessToken: (opts?: { prompt?: string }) => void;
}

interface GoogleAccounts {
  oauth2: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
      error_callback?: (err: { type?: string; message?: string }) => void;
    }) => GoogleTokenClient;
  };
}

let gsiLoading: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  const w = window as unknown as { google?: { accounts?: GoogleAccounts } };
  if (w.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiLoading) return gsiLoading;

  gsiLoading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoading = null;
      reject(new Error('Could not load Google Sign-In script. Check your network connection.'));
    };
    document.head.appendChild(script);
  });
  return gsiLoading;
}

/**
 * Obtains a temporary OAuth 2.0 access token with youtube.upload scope
 * using Google Identity Services in the browser.
 */
export async function requestGoogleUploadToken(clientId: string): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) throw new Error('Enter your Google OAuth 2.0 Client ID first.');

  await loadGoogleIdentityScript();
  const w = window as unknown as { google?: { accounts?: GoogleAccounts } };
  const oauth2 = w.google?.accounts?.oauth2;
  if (!oauth2) throw new Error('Google Identity Services failed to initialize.');

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: trimmed,
      scope: 'https://www.googleapis.com/auth/youtube.upload',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google authorization was cancelled.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google authorization popup failed or was blocked.'));
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

/**
 * Performs an official YouTube Data API v3 resumable video upload.
 */
export async function uploadToYouTube(params: {
  blob: Blob;
  title: string;
  description: string;
  privacy: YouTubePrivacy;
  accessToken: string;
  onProgress?: (percent: number) => void;
}): Promise<{ videoId: string; watchUrl: string; shortsUrl: string }> {
  const { blob, title, description, privacy, accessToken, onProgress } = params;

  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(blob.size),
        'X-Upload-Content-Type': blob.type || 'video/mp4',
      },
      body: JSON.stringify({
        snippet: {
          title: title.trim().slice(0, 100) || 'ClipForge Short',
          description: description.trim().slice(0, 5000),
          categoryId: '22',
        },
        status: {
          privacyStatus: privacy,
          selfDeclaredMadeForKids: false,
        },
      }),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(`YouTube upload start failed (HTTP ${initRes.status}): ${errText.slice(0, 220)}`);
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('YouTube did not return a resumable upload URL.');
  }

  const videoId = await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', blob.type || 'video/mp4');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          if (data.id) resolve(data.id);
          else reject(new Error('Upload succeeded but YouTube returned no video ID.'));
        } catch {
          reject(new Error('Could not parse YouTube upload response.'));
        }
      } else {
        reject(new Error(`YouTube upload failed (HTTP ${xhr.status}): ${xhr.responseText.slice(0, 200)}`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading to YouTube.'));
    xhr.send(blob);
  });

  return {
    videoId,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
    shortsUrl: `https://www.youtube.com/shorts/${videoId}`,
  };
}

/**
 * Publishes an Instagram Reel via the official Meta Instagram Graph API.
 * Note: Meta requires a publicly reachable HTTPS video_url (no direct browser file uploads).
 */
export async function publishInstagramReel(params: {
  igUserId: string;
  accessToken: string;
  videoUrl: string;
  caption: string;
  onStatus?: (msg: string) => void;
}): Promise<{ mediaId: string }> {
  const { igUserId, accessToken, videoUrl, caption, onStatus } = params;
  if (!igUserId.trim() || !accessToken.trim()) {
    throw new Error('Enter both your Instagram Business Account ID and Graph API Access Token.');
  }
  if (!/^https:\/\//i.test(videoUrl.trim())) {
    throw new Error('Instagram Graph API requires a publicly accessible HTTPS video URL.');
  }

  onStatus?.('Creating Instagram Reel container…');
  const createParams = new URLSearchParams({
    media_type: 'REELS',
    video_url: videoUrl.trim(),
    caption: caption.trim().slice(0, 2200),
    access_token: accessToken.trim(),
  });

  const createRes = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId.trim())}/media?${createParams.toString()}`,
    { method: 'POST' }
  );
  const createData = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !createData.id) {
    throw new Error(createData?.error?.message || `Instagram container failed (HTTP ${createRes.status}).`);
  }

  const creationId: string = createData.id;

  // Poll until Instagram finishes ingesting the video URL
  for (let attempt = 0; attempt < 24; attempt++) {
    onStatus?.(`Processing Reel on Instagram (${attempt + 1}/24)…`);
    await new Promise((r) => setTimeout(r, 3000));
    const statusRes = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(creationId)}?fields=status_code,status&access_token=${encodeURIComponent(accessToken.trim())}`
    );
    const statusData = await statusRes.json().catch(() => ({}));
    if (statusData.status_code === 'FINISHED') break;
    if (statusData.status_code === 'ERROR' || statusData.status_code === 'EXPIRED') {
      throw new Error(statusData.status || 'Instagram failed to process the video URL.');
    }
    if (attempt === 23) {
      throw new Error('Instagram processing timed out. Try checking your public video URL.');
    }
  }

  onStatus?.('Publishing Reel…');
  const pubParams = new URLSearchParams({
    creation_id: creationId,
    access_token: accessToken.trim(),
  });
  const pubRes = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId.trim())}/media_publish?${pubParams.toString()}`,
    { method: 'POST' }
  );
  const pubData = await pubRes.json().catch(() => ({}));
  if (!pubRes.ok || !pubData.id) {
    throw new Error(pubData?.error?.message || `Instagram publish failed (HTTP ${pubRes.status}).`);
  }

  return { mediaId: pubData.id };
}

export function canShareFileNatively(file: File): boolean {
  try {
    return typeof navigator !== 'undefined' && Boolean(navigator.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

export async function shareFileNatively(file: File, title: string, text: string): Promise<void> {
  await navigator.share({ files: [file], title, text });
}
