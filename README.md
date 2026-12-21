# ClipForge

ClipForge turns a video into 30-second clips in your browser. Choose a frame, aspect ratio, filter and headline once, then export all clips or a range. A final piece shorter than 1.5 seconds joins the previous clip. No ClipForge account, database or cloud video storage is required.

![ClipForge home screen with the upload panel and three alpine demo clips](docs/import.webp)

## Run locally

Install Node.js 22.12 or newer and pnpm. The optional local link importer also needs Python 3.11 or newer. You can skip `pnpm setup:import` to work with local files, the demo or direct links that support browser access.

```sh
pnpm install --frozen-lockfile
pnpm setup:import
pnpm dev
```

Open the localhost address printed by Vite. The setup command creates a project-local Python environment with [yt-dlp](https://github.com/yt-dlp/yt-dlp), its [JavaScript support](https://github.com/yt-dlp/yt-dlp/wiki/EJS) and an FFmpeg fallback. Run it again to update the importer. If Python is not detected, set `PYTHON_BIN` to its executable before setup.

## Import and keep editing

1. Choose **Try demo** for a silent 90-second sample, drop a video onto **Upload file**, or paste a URL anywhere on the home screen.
2. **Paste link** accepts a direct MP4, MOV or WebM address, or a single authorized YouTube watch, Shorts, embed or youtu.be link. For YouTube, choose a quality ceiling of 360p, 720p or 1080p. Select **Import & cut**. You can cancel during download.
3. The studio opens after the first frame decodes. **Save source** downloads the full imported file at the imported quality and leaves your edits open.
4. Use **Change video** to start again. Refreshing the page clears the editing session.

## Style and export

![ClipForge studio showing the preview, clip strip and batch style controls](docs/studio.webp)

- Select a thumbnail or press the left and right arrow keys to change clips. Use the space bar to play or pause when the page has focus. Escape closes the expanded preview.
- **Style** starts with a centered 9:16 crop. Pan the crop to follow the subject, or use Blur, Black or Color to keep the full picture. Each setting applies to the batch.
- **Rotate** turns the picture in 90° steps or one degree at a time and can mirror either axis. Rotation recenters the crop. Headlines stay upright.
- In **Text**, type a headline, drag it in the preview and drag its corner to resize it. Numbering follows the source order, so a range starting at clip 8 begins with PART 8.
- **Export clips** offers the current clip, all clips, the first ten when available, or an inclusive range. Check the output dimensions and format before exporting. Muting the preview and showing the composition grid have no effect on exported files.
- Keep the tab open and allow multiple downloads. If the browser blocks a download, save it from the results list before closing the dialog. For long videos, smaller ranges reduce the memory and disk space needed for the finished files.

ClipForge uses WebCodecs with Mediabunny to encode from source timestamps when supported. The real-time recorder fallback can vary in timing under load. Available codecs determine whether the browser produces MP4 or WebM. Try 720p if the device struggles with high resolutions.

### If a link fails

| Message or symptom | What to do |
| --- | --- |
| YouTube requires verification, sign-in, membership or age checks | Use an authorized local copy. For [your own uploads](https://support.google.com/youtube/answer/56100), open YouTube Studio, select Content and choose Download from the video's menu. |
| A file link returns a webpage, 401 or 403 | Use a fresh URL that returns the video itself. A file-sharing page may require the provider's own download button. |
| Missing formats or runtime | Run `pnpm setup:import` again, restart Vite, then try a lower quality. |
| Unsupported codec or container | Use H.264 with AAC in MP4, or VP9 with Opus in WebM. MOV support varies by browser. |
| A large import fails | Try a lower quality and check available local disk space. Link imports allow up to three hours and 6 GiB. A merge can temporarily require several times the file size. |

Use only media you have permission to download under the source platform's terms. The importer never asks for browser cookies or credentials. A public listing does not guarantee that YouTube will allow downloading. Playlists, active livestreams and upcoming videos are unsupported.

## How link import works

- Direct file links are fetched in the browser first. For a browser network or cross-origin failure, the local app can retry public HTTP(S) file URLs on standard ports. It validates each redirect and does not pass login cookies.
- YouTube uses a local Python worker invoked by Vite. It requests one video, merges separate tracks when available and streams the finished file into the same browser workflow as a local upload. The helper handles one import at a time and times out after two hours.
- The worker uses a unique system temporary directory outside the web root. ClipForge removes it after transfer, cancellation or handled failure. An abrupt system shutdown can leave temporary data behind. If you used an older version, move any media you want to keep out of `public/downloads` before building or sharing the site.
- The helper runs only on loopback in `pnpm dev` and `pnpm preview`. Keep the server local. Deploying the static `dist` folder supports local upload and direct links that allow browser access. It does not run Python.

## Check the project

```sh
pnpm test
pnpm lint
pnpm build
pnpm preview
```

After setup, run the offline importer tests from the project root. The tests generate their own media, exercise real downloads against a local test server and verify that FFmpeg can decode both tracks after merging. They do not contact YouTube.

| System | Test command |
| --- | --- |
| Windows PowerShell | `.\.venv\Scripts\python.exe -m unittest discover -s server -v` |
| macOS or Linux | `.venv/bin/python -m unittest discover -s server -v` |
