import sys
import json
import os
import subprocess

# Ensure UTF-8 output on Windows
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')

def download_youtube(url, output_dir):
    try:
        import imageio_ffmpeg
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        ffmpeg_exe = None

    os.makedirs(output_dir, exist_ok=True)
    out_tmpl = os.path.join(output_dir, "%(id)s.%(ext)s")

    cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "--no-check-certificates",
        "--geo-bypass",
        "--js-runtimes",
        "node:node",
        "--no-playlist",
        "-f",
        "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best[ext=mp4]/best",
        "--merge-output-format",
        "mp4",
        "-o",
        out_tmpl,
        "--print-json",
    ]

    if ffmpeg_exe:
        cmd.extend(["--ffmpeg-location", ffmpeg_exe])

    cmd.append(url)

    proc = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    
    # If yt-dlp failed, return the specific error message
    if proc.returncode != 0:
        error_msg = proc.stderr or proc.stdout or "Failed to download YouTube video"
        if "Video unavailable" in error_msg or "unavailable" in error_msg.lower():
            error_msg = "This YouTube video is unavailable or private."
        elif "Sign in to confirm" in error_msg or "bot" in error_msg.lower():
            error_msg = "YouTube requested sign-in for this video. Please try another video or upload your video file directly."
        return {"success": False, "error": error_msg}

    try:
        # Find json line in stdout
        lines = [line.strip() for line in proc.stdout.splitlines() if line.strip().startswith('{') and line.strip().endswith('}')]
        if not lines:
            return {"success": False, "error": proc.stderr or "Could not extract video metadata from YouTube."}
            
        info = json.loads(lines[-1])
        video_id = info.get("id")
        if not video_id:
            return {"success": False, "error": "Could not identify downloaded video."}

        title = info.get("title") or f"YouTube Video ({video_id})"
        duration = info.get("duration") or 0
        file_name = f"{video_id}.mp4"
        file_path = os.path.join(output_dir, file_name)

        if not os.path.exists(file_path):
            return {"success": False, "error": f"Downloaded file not found at {file_path}"}

        return {
            "success": True,
            "title": title,
            "videoId": video_id,
            "duration": duration,
            "fileName": file_name,
            "fileUrl": f"/downloads/{file_name}"
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"success": False, "error": "Missing URL or output dir"}))
        sys.exit(1)
    url = sys.argv[1]
    out_dir = sys.argv[2]
    res = download_youtube(url, out_dir)
    print(json.dumps(res))
