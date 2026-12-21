import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const windows = process.platform === 'win32'
const envPython = resolve('.venv', windows ? 'Scripts/python.exe' : 'bin/python')

function run(exe, ...args) {
  const result = spawnSync(exe, args, { stdio: 'inherit', shell: false })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status || 1)
}

const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 12)) {
  throw new Error('Use Node 22.12 or newer for Vite and YouTube support.')
}

if (!existsSync(envPython)) {
  const python = process.env.PYTHON_BIN || (windows ? 'py' : 'python3')
  const commands = windows && python === 'py' ? ['py', 'python'] : [python]
  const base = commands.find(cmd => spawnSync(cmd, ['-c', 'import sys; sys.exit(sys.version_info < (3, 11))']).status === 0)
  if (!base) throw new Error('Install Python 3.11+ or set PYTHON_BIN to your Python executable.')
  run(base, '-m', 'venv', '.venv')
}
run(envPython, '-m', 'pip', 'install', '--upgrade', '-r', 'server/requirements.txt')
run(envPython, '-c', 'import yt_dlp, yt_dlp_ejs, imageio_ffmpeg; print("yt-dlp", yt_dlp.version.__version__, "FFmpeg", imageio_ffmpeg.get_ffmpeg_version())')
console.log('Video import tools are ready. Run pnpm dev.')
