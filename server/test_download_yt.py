"""Offline tests for public link validation, error reporting and media handling."""
import contextlib
import http.server
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading
import unittest
from unittest.mock import patch

import download_yt as worker


class ImportTests(unittest.TestCase):
    def test_youtube_links(self):
        url = 'https://www.youtube.com/watch?v=abcde_123-4'
        for link in (url + '&t=42&list=ignored', 'https://youtu.be/abcde_123-4?si=x',
                     'https://m.youtube.com/shorts/abcde_123-4?feature=share',
                     'https://www.youtube-nocookie.com/embed/abcde_123-4'):
            self.assertEqual(worker.youtube_url(worker.parse_url(link)), url)
        with self.assertRaises(worker.ImportFailure):
            worker.youtube_url(worker.parse_url('https://youtube.com/playlist?list=x'))
        self.assertIsNone(worker.youtube_url(worker.parse_url('https://example.org/watch?v=abcde_123-4')))

    def test_validation(self):
        for link in ('file:///movie.mp4', 'https://user:pass@example.org/',
                     'http://example.org:8080/a', 'http://[::1', 'https://e.org/a\nb'):
            with self.assertRaises(worker.ImportFailure):
                worker.parse_url(link)

    def test_rejects_nonpublic_addresses_even_in_mixed_dns_answers(self):
        for address in ('127.0.0.1', '169.254.169.254', '192.168.1.1', '::1', '::ffff:127.0.0.1',
                        'fd12::1', '224.0.0.1', '0.0.0.0', '100.64.0.1'):
            answer = [(socket.AF_INET, 1, 6, '', (ip, 443)) for ip in ('8.8.8.8', address)]
            with patch.object(socket, 'getaddrinfo', return_value=answer), self.assertRaises(worker.ImportFailure):
                worker.addresses('example.org', 443)

    def test_error_reasons(self):
        self.assertEqual(worker.youtube_error('both codecs failed'), 'both codecs failed')
        self.assertIn('requires verification', worker.youtube_error('Sign in to confirm you’re not a bot'))
        self.assertIn('age verification', worker.youtube_error('Sign in to confirm your age'))
        self.assertIn('private', worker.youtube_error('Private video. Sign in.'))
        self.assertIn('429', worker.youtube_error('HTTP Error 429'))
        self.assertNotIn('token', worker.youtube_error('Failed to fetch https://example.org?token=secret'))

    def test_containers(self):
        self.assertEqual(worker.container(b'\0\0\0\x10ftypisom'), 'mp4')
        self.assertEqual(worker.container(b'\0\0\0\x10ftypqt  '), 'mov')
        self.assertEqual(worker.container(b'\x1a\x45\xdf\xa3...webm'), 'webm')
        with self.assertRaises(worker.ImportFailure):
            worker.container(b'<html>error</html>')


@contextlib.contextmanager
def fixture_server():
    class Files(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if self.path.startswith('/redirect'):
                self.send_response(302)
                self.send_header('Location', '/sample.mp4?sig=one%2Ftwo&until=123')
                self.end_headers()
            elif self.path == '/private':
                self.send_response(302)
                self.send_header('Location', 'http://127.0.0.1/private')
                self.end_headers()
            else:
                super().do_GET()

    with tempfile.TemporaryDirectory() as tmp, contextlib.chdir(tmp):
        with http.server.ThreadingHTTPServer(('127.0.0.1', 0), Files) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                yield server.server_address
            finally:
                server.shutdown()
                thread.join()


class TransferTests(unittest.TestCase):
    def test_direct_download_and_redirect_checks(self):
        def local_fixture(host, port):
            if host == 'media.example':
                return [(socket.AF_INET, addr)]
            return original(host, port)

        original = worker.addresses
        with fixture_server() as addr, patch.object(worker, 'addresses', local_fixture):
            data = b'\0\0\0\x10ftypisom' + b'a' * 20000
            Path('sample.mp4').write_bytes(data)
            with self.assertRaises(worker.ImportFailure):
                worker.direct('http://media.example/private', lambda *a: None)
            with patch.object(worker, 'MAX_BYTES', 200), self.assertRaises(worker.ImportFailure):
                worker.direct('http://media.example/redirect', lambda *a: None)
            ext = worker.direct('http://media.example/redirect', lambda *a: None)
            self.assertEqual(Path('video.' + ext).read_bytes(), data)

    def test_offline_video_and_audio_merge(self):
        # Only the YouTube metadata step is replaced. yt-dlp selects and downloads
        # two generated tracks from the fixture, then FFmpeg muxes the actual MP4.
        import imageio_ffmpeg
        import yt_dlp

        with fixture_server() as (host, port):
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
            subprocess.run([ffmpeg, '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=160x90:d=1',
                            '-f', 'lavfi', '-i', 'sine=duration=1', '-map', '0:v', '-c:v', 'libx264',
                            'picture.mp4', '-map', '1:a', '-c:a', 'aac', 'sound.m4a'], check=True)
            base = f'http://{host}:{port}/'

            def extract(ydl, url, download):
                return ydl.process_ie_result({
                    'id': 'abcde_123-4', 'title': 'Importer test', 'duration': 1,
                    'extractor': 'fixture', 'extractor_key': 'fixture', 'webpage_url': url,
                    'formats': [
                        {'format_id': 'v', 'url': base + 'picture.mp4', 'ext': 'mp4',
                         'vcodec': 'avc1', 'acodec': 'none', 'height': 90, 'width': 160},
                        {'format_id': 'a', 'url': base + 'sound.m4a', 'ext': 'm4a',
                         'vcodec': 'none', 'acodec': 'mp4a'},
                    ],
                }, download=download)

            progress = []
            with patch.object(yt_dlp.YoutubeDL, 'extract_info', extract), \
                    patch.object(worker.shutil, 'which', return_value=None), \
                    patch.dict(os.environ, {'NO_PROXY': '127.0.0.1', 'no_proxy': '127.0.0.1'}):
                ext, title = worker.youtube('https://www.youtube.com/watch?v=abcde_123-4', 1080,
                                            lambda stage, *a, **kw: progress.append(stage))
            self.assertEqual((ext, title), ('mp4', 'Importer test'))
            self.assertIn('Downloading audio', progress)
            self.assertIn('Downloading video', progress)
            subprocess.run([ffmpeg, '-loglevel', 'error', '-i', 'video.mp4', '-map', '0:v:0',
                            '-map', '0:a:0', '-f', 'null', '-'], check=True)


if __name__ == '__main__':
    unittest.main()
