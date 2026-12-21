"""One import, one temporary working directory. JSON in, JSON lines out."""
import http.client
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import socket
import ssl
import sys
import time
from urllib.parse import parse_qs, quote, urljoin, urlsplit

MAX_BYTES = 6 * 1024**3
MAX_SECONDS = 10800
YOUTUBE = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
           "youtu.be", "www.youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"}


class ImportFailure(Exception):
    pass


def report(**fields):
    print(json.dumps(fields), flush=True)


class Progress:
    def __init__(self):
        self.last = 0

    def __call__(self, stage, done=0, total=None, force=False):
        now = time.monotonic()
        if force or now - self.last > .4:
            report(stage=stage, done=done, total=total)
            self.last = now


def parse_url(url):
    if (not isinstance(url, str) or len(url) > 8192 or re.search(r'[\s\x00-\x1f\x7f\\]', url)):
        raise ImportFailure("Paste one complete video URL.")
    try:
        u = urlsplit(url)
        if (u.scheme not in ('http', 'https') or not u.hostname or u.username is not None
                or '%' in u.hostname or u.port not in (None, 443 if u.scheme == 'https' else 80)):
            raise ValueError
        u.hostname.encode('idna')
        return u
    except (ValueError, UnicodeError):
        raise ImportFailure("Use a public HTTP or HTTPS link without credentials or a custom port.")


def youtube_url(u):
    host = u.hostname.lower().rstrip('.')
    if host not in YOUTUBE:
        return None
    path = u.path.strip('/')
    if host in ('youtu.be', 'www.youtu.be'):
        vid = path
    elif path == 'watch':
        vid = parse_qs(u.query).get('v', [''])[0]
    else:
        prefix, _, vid = path.partition('/')
        if prefix not in ('shorts', 'embed', 'live', 'v'):
            vid = ''
    if not re.fullmatch(r'[A-Za-z0-9_-]{11}', vid):
        raise ImportFailure("Paste a single YouTube watch, Shorts or youtu.be video link. Playlists are unsupported.")
    return 'https://www.youtube.com/watch?v=' + vid


def addresses(host, port):
    resolved = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    result = []
    for family, _, _, _, addr in resolved:
        ip = ipaddress.ip_address(addr[0])
        if (not ip.is_global or ip.is_multicast or ip.is_reserved or ip.is_loopback or
                ip.is_link_local or ip.is_unspecified or ip.is_private or
                (ip.version == 6 and (ip.ipv4_mapped or ip.sixtofour or ip.teredo or ip.is_site_local
                                      or ip in ipaddress.ip_network('64:ff9b::/96')))):
            raise ImportFailure("Only public video hosts are supported. Use local upload for a private file.")
        result.append((family, addr))
    if not result:
        raise ImportFailure("The video host did not resolve.")
    return result


def connect_public(u):
    """Use the validated IP for the TCP socket and the original host for TLS and Host."""
    host = u.hostname.encode('idna').decode('ascii')
    secure = u.scheme == 'https'
    port = 443 if secure else 80
    error = None
    for family, addr in addresses(host, port):
        sock = socket.socket(family, socket.SOCK_STREAM)
        sock.settimeout(35)
        try:
            sock.connect(addr)
            if secure:
                sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
            conn = http.client.HTTPConnection(host, port, timeout=35)
            conn.sock = sock
            conn.auto_open = False
            return conn
        except OSError as e:
            sock.close()
            error = e
    raise error


def container(head):
    if head[4:8] in (b'ftyp', b'moov', b'mdat', b'wide'):
        return 'mov' if head[8:12] == b'qt  ' or head[4:8] == b'wide' else 'mp4'
    if head.startswith(b'\x1a\x45\xdf\xa3') and b'webm' in head[:1024].lower():
        return 'webm'
    raise ImportFailure("The server did not send an MP4, MOV or WebM video. Use a direct media URL, not a share page.")


def direct(url, progress):
    for _ in range(6):
        u = parse_url(url)
        if u.hostname.lower().rstrip('.') in YOUTUBE:
            raise ImportFailure("Paste the YouTube video link directly.")
        conn = connect_public(u)
        try:
            target = quote(u.path or '/', safe="/%:!$&'()*+,;=@-._~")
            if u.query:
                target += '?' + quote(u.query, safe="/?%:!$&'()*+,;=@-._~")
            host = u.hostname.encode('idna').decode()
            conn.request("GET", target, headers={"Host": f"[{host}]" if ':' in host else host,
                         "User-Agent": "ClipForge-Local-Importer/1.0", "Accept": "video/*,application/octet-stream",
                         "Accept-Encoding": "identity", "Connection": "close"})
            with conn.getresponse() as response:
                if response.status in (301, 302, 303, 307, 308):
                    location = response.getheader('Location')
                    if not location:
                        raise ImportFailure("The host returned an empty redirect.")
                    url = urljoin(url, location)
                    if u.scheme == "https" and parse_url(url).scheme != "https":
                        raise ImportFailure("The host redirected from HTTPS to HTTP. Use a secure media link.")
                    continue
                if response.status != 200:
                    if response.status in (401, 403):
                        raise ImportFailure(f"HTTP {response.status}. This link needs access or has expired. Try a fresh authorized file URL.")
                    raise ImportFailure(f"The media host returned HTTP {response.status}. Check the source URL.")
                total = response.length
                if total is not None and total > MAX_BYTES:
                    raise ImportFailure("The video exceeds the 6 GiB import limit.")
                head = response.read(4096)
                ext = container(head)
                size = 0
                with open('video.' + ext, 'xb') as out:
                    chunk = head
                    while chunk:
                        size += len(chunk)
                        if size > MAX_BYTES:
                            raise ImportFailure("The video exceeds the 6 GiB import limit.")
                        out.write(chunk)
                        progress("Downloading video", size, total)
                        chunk = response.read(512 * 1024)
                if total is not None and size != total:
                    raise ImportFailure("The download stopped early. Retry with a fresh link.")
                return ext
        finally:
            conn.close()
    raise ImportFailure("Too many redirects. Paste the final video link.")


def youtube_error(message):
    text = re.sub(r'\x1b\[[0-9;]*m', '', str(message)).replace('’', "'")
    s = text.lower()
    if re.search(r"(?:confirm|verify) (?:that )?you(?:'re| are) (?:not (?:a )?(?:bot|robot)|human)|unusual traffic|captcha", s):
        return "YouTube requires verification for this request. Use an authorized local copy or a direct file link."
    if 'age-restricted' in s or 'confirm your age' in s or 'age restriction' in s:
        return "YouTube requires age verification. Import an authorized local copy."
    if 'private video' in s or 'members-only' in s or 'members only' in s:
        return "This video is private or members-only. Import an authorized local copy."
    if 'sign in' in s or 'login required' in s:
        return "YouTube requires sign-in. Import an authorized local copy."
    if re.search(r'http(?: error)? 429\b|too many requests', s):
        return "YouTube rate-limited the request (429). Try later or use your original video."
    if re.search(r'http(?: error)? 403\b|403 forbidden', s):
        return "YouTube refused the media request (403). Update the importer or use an authorized file."
    if 'requested format' in s or 'no video formats' in s:
        return "No compatible MP4 or WebM with audio was available. Check FFmpeg and run pnpm setup:import again."
    if 'javascript runtime' in s or 'challenge solving' in s:
        return "The YouTube runtime is unavailable. Check Node and run pnpm setup:import again."
    # Preserve unrelated errors such as 'both formats', without displaying signed links.
    return re.sub(r'https?://\S+', '[URL]', text).splitlines()[-1][:350] if text.strip() else "YouTube import failed."


def youtube(url, quality, progress):
    try:
        import yt_dlp
        import yt_dlp_ejs  # installed with the default group
    except ImportError:
        raise ImportFailure("Run pnpm setup:import to install yt-dlp and its JavaScript support, then restart.")
    ignored = []

    def accept(info, *, incomplete=False):
        if info.get('is_live') or info.get('live_status') in ('is_live', 'is_upcoming'):
            ignored.append("Use a finished recording. Live and upcoming videos are unsupported.")
        elif (info.get('duration') or 0) > MAX_SECONDS:
            ignored.append("Choose a video up to three hours long.")
        elif (info.get('filesize') or 0) > MAX_BYTES:
            ignored.append("The video exceeds 6 GiB. Choose a lower quality.")
        if ignored:
            return ignored[-1]

    def hook(p):
        if p.get('status') != 'downloading':
            return
        info = p.get('info_dict', {})
        stage = 'Downloading audio' if info.get('vcodec') == 'none' else 'Downloading video'
        progress(stage, p.get('downloaded_bytes', 0), p.get('total_bytes') or p.get('total_bytes_estimate'))

    fmt = f'[height<={quality}]'
    single = f'b[ext=mp4]{fmt}/b[ext=webm]{fmt}'
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        try:
            import imageio_ffmpeg
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        except (ImportError, RuntimeError):
            pass
    if ffmpeg:
        formats = (f'bv[ext=mp4][vcodec^=avc1]{fmt}+ba[ext=m4a]/'
                   f'bv[ext=webm][vcodec^=vp9]{fmt}+ba[ext=webm]/' + single)
    else:
        formats = single
    args = ['--ignore-config', '--no-geo-bypass', '--no-playlist', '--no-plugin-dirs', '--no-remote-components',
            '--js-runtimes', 'node:' + os.environ.get('CF_NODE', 'node'),
            '--no-cache-dir', '--quiet', '--no-warnings', '--no-progress',
            '--socket-timeout', '30', '--retries', '2', '--fragment-retries', '2',
            '--abort-on-unavailable-fragments', '--max-filesize', str(MAX_BYTES),
            '--format', formats, '--output', 'video.%(ext)s']
    if ffmpeg:
        args.extend(['--ffmpeg-location', ffmpeg])
    options = yt_dlp.parse_options(args).ydl_opts
    options.update(progress_hooks=[hook], match_filter=accept,
                   postprocessor_hooks=[lambda p: progress('Preparing video and audio', force=True)])
    progress("Checking YouTube formats", force=True)
    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(url, download=True)
    except yt_dlp.utils.YoutubeDLError as exc:
        raise ImportFailure(youtube_error(exc))
    if ignored:
        raise ImportFailure(ignored[-1])
    for ext in ('mp4', 'webm'):
        path = Path('video.' + ext)
        if path.is_file() and 0 < path.stat().st_size <= MAX_BYTES:
            with path.open('rb') as fp:
                if container(fp.read(4096)) != ext:
                    raise ImportFailure("The downloaded file has an unexpected media format.")
                return ext, (info or {}).get('title')
    raise ImportFailure("No complete video under 6 GiB was produced. Choose a lower quality or check available disk space.")


def run():
    request = json.load(sys.stdin)
    url = request['url'].strip()
    canonical = youtube_url(parse_url(url))
    progress = Progress()
    quality = request.get('quality', 1080)
    if type(quality) is not int or quality not in (360, 720, 1080):
        raise ImportFailure("Select a supported resolution.")
    if canonical:
        ext, title = youtube(canonical, quality, progress)
    else:
        ext, title = direct(url, progress), None
    report(ready=ext, title=title)


if __name__ == '__main__':
    try:
        run()
    except ImportFailure as e:
        report(error=str(e))
        sys.exit(1)
    except ssl.SSLError:
        report(error="Secure connection failed. Check the certificate or use another link.")
        sys.exit(1)
    except TimeoutError:
        report(error="The video host timed out. Try again or use a different link.")
        sys.exit(1)
    except (OSError, http.client.HTTPException) as e:
        report(error="Check free disk space." if getattr(e, 'errno', 0) == 28 else
               f"Transfer failed ({type(e).__name__}). Check the connection and the source URL.")
        sys.exit(1)
    except Exception as e:
        report(error=f"Import failed ({type(e).__name__}). Run pnpm setup:import to update dependencies.")
        sys.exit(1)
