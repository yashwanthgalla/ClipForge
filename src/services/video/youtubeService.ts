import { formatBytes } from '../../utils/memoryUtils';

const endpoint = '/api/import-video';
const maxSize = 6 * 1024 ** 3;
const youtubeHosts = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com',
]);

export function isYouTubeLink(input: string) {
  try {
    return youtubeHosts.has(new URL(input).hostname.replace(/\.$/, ''));
  } catch {
    return false;
  }
}

export const localImporter = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

type Report = (status: string) => void;
function describe(stage: string, done = 0, total = 0) {
  if (!done) return stage;
  return stage + ' · ' + formatBytes(done) +
    (total ? ' of ' + formatBytes(total) + ' (' + Math.min(100, Math.floor(done * 100 / total)) + '%)' : '');
}

async function localDownload(url: string, quality: number, report: Report, signal: AbortSignal) {
  if (!localImporter) {
    throw new Error('This link needs the local importer. Run pnpm setup:import and pnpm dev on your computer, or upload an authorized copy.');
  }
  const headers = { 'X-ClipForge-Job': crypto.randomUUID() };
  let finished = false;
  let timer: number;
  async function progress() {
    try {
      const response = await fetch(endpoint, { headers, signal, cache: 'no-store' });
      if (response.ok) {
        const update = await response.json();
        if (!finished && update.stage) report(describe(update.stage, update.done, update.total));
      }
    } catch { /* The import request reports failures. */ }
    if (!finished) timer = window.setTimeout(progress, 900);
  }
  timer = window.setTimeout(progress, 700);
  try {
    const response = await fetch(endpoint, {
      method: 'POST', signal, headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, quality }),
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('video/')) {
      const data = await response.json().catch(() => null);
      throw new Error(data?.error || 'Local importer unavailable. Start ClipForge with pnpm dev or pnpm preview.');
    }
    return response;
  } finally {
    finished = true;
    clearTimeout(timer);
  }
}

async function readVideo(response: Response, stage: string, report: Report) {
  const total = Number(response.headers.get('content-length')) || 0;
  if (total > maxSize || !response.body || /^(text\/|application\/(json|xml))/i.test(response.headers.get('content-type') || '')) {
    await response.body?.cancel();
    throw new Error(total > maxSize ? 'Choose a file under 6 GiB.' : 'This URL returned a page instead of video. Use a direct MP4, MOV or WebM link.');
  }
  let done = 0;
  let last = 0;
  report(stage);
  // Let the browser back the Blob with disk storage. Never keep a JS array of all chunks.
  const stream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      done += chunk.byteLength;
      if (done > maxSize) throw new Error('The video exceeds the 6 GiB import limit.');
      if (Date.now() - last > 300) {
        last = Date.now();
        report(describe(stage, done, total));
      }
      controller.enqueue(chunk);
    },
  }));
  const blob = await new Response(stream).blob();
  const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
  const header = String.fromCharCode(...head);
  if (header.startsWith('\x1a\x45\xdf\xa3') && header.toLowerCase().includes('webm')) {
    return { blob, ext: 'webm', type: 'video/webm' };
  }
  const box = header.slice(4, 8);
  if (['ftyp', 'moov', 'mdat', 'wide'].includes(box)) {
    const mov = header.slice(8, 12) === 'qt  ' || box === 'wide';
    return { blob, ext: mov ? 'mov' : 'mp4', type: mov ? 'video/quicktime' : 'video/mp4' };
  }
  throw new Error('This is not a supported video. Use a direct MP4, MOV or WebM link.');
}

export async function loadWebVideo(
  input: string, report: Report, signal: AbortSignal, quality = 1080,
): Promise<{ file: File; name: string }> {
  let url: URL;
  try {
    url = new URL(input.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
  } catch {
    throw new Error('Use an HTTP or HTTPS video URL without a username or password.');
  }
  const youtube = isYouTubeLink(url.href);
  let response: Response | undefined;
  if (!youtube) {
    report('Connecting to video host');
    try {
      response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof TypeError)) throw error;
      if (!localImporter) throw new Error('The host is unreachable or blocks browser downloads. Try the local app or upload a file.');
      // Browser fetch cannot distinguish a network failure from a CORS denial.
    }
    if (response && response.status !== 200) {
      await response.body?.cancel();
      throw new Error('Video host returned HTTP ' + response.status + '. Check access or paste a fresh link.');
    }
  }
  const fromHelper = !response;
  if (!response) {
    report(youtube ? 'Checking YouTube formats' : 'Trying the local importer');
    response = await localDownload(url.href, quality, report, signal);
  }
  const { blob, ext, type } = await readVideo(response, fromHelper ? 'Opening video' : 'Downloading video', report);
  signal.throwIfAborted();
  const raw = youtube ? response.headers.get('X-Video-Title') : url.pathname.split('/').pop();
  let title = raw || '';
  try { title = decodeURIComponent(title); } catch { /* A literal percent sign is valid in a filename. */ }
  const base = title.replace(/\.(mp4|mov|webm)$/i, '').replace(/[<>:"/\\|?*]/g, '_').trim().slice(0, 120);
  const name = (base || (youtube ? 'YouTube video' : 'Web video')) + '.' + ext;
  return { file: new File([blob], name, { type }), name };
}
