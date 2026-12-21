import { spawn, type ChildProcess } from 'node:child_process'
import { createReadStream, existsSync } from 'node:fs'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import type { ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { pipeline } from 'node:stream/promises'
import type { Connect, Plugin } from 'vite'

const mediaTypes = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }
type Progress = { stage: string, done?: number, total?: number }
type Result = { ready: keyof typeof mediaTypes, title?: string }
const windows = process.platform === 'win32'

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

// A cancelled merge can leave an FFmpeg child running. Stop the worker tree.
function stop(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  if (windows) {
    spawn('taskkill.exe', ['/pid', String(child.pid), '/T', '/F'], {
      windowsHide: true, stdio: 'ignore',
    }).on('error', () => child.kill())
  } else {
    try { process.kill(-child.pid, 'SIGKILL') } catch { child.kill() }
  }
}

function download(root: string, cwd: string, body: string, signal: AbortSignal,
                  onProgress: (p: Progress) => void): Promise<Result> {
  return new Promise((resolve, reject) => {
    const envPython = join(root, '.venv', windows ? 'Scripts/python.exe' : 'bin/python')
    const python = existsSync(envPython) ? envPython : process.env.PYTHON_BIN || (windows ? 'python' : 'python3')
    const child = spawn(python, ['-I', '-X', 'utf8', join(root, 'server/download_yt.py')], {
      cwd, env: { ...process.env, CF_NODE: process.execPath },
      shell: false, detached: !windows, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    })
    let result: Result | undefined
    let error = 'Video import failed. Run pnpm setup:import and check disk space.'
    const abort = () => stop(child)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    child.once('error', () => { error = 'Python is unavailable. Run pnpm setup:import first.' })
    child.stdin.on('error', () => { /* The worker may have exited before reading stdin. */ })
    child.stdin.end(body)
    createInterface({ input: child.stdout }).on('line', line => {
      if (!line.startsWith('{')) return
      try {
        const event = JSON.parse(line)
        if (typeof event.error === 'string') error = event.error
        else if (Object.hasOwn(mediaTypes, event.ready)) result = event
        else if (typeof event.stage === 'string') onProgress(event)
      } catch { /* Ignore third-party diagnostics. */ }
    })
    child.once('close', code => {
      signal.removeEventListener('abort', abort)
      if (signal.aborted) reject(signal.reason)
      else if (code === 0 && result) resolve(result)
      else reject(new Error(error))
    })
  })
}

export function importHandler(root: string): Connect.NextHandleFunction {
  const jobs = new Map<string, Progress>()
  return async (req, res, next) => {
    if (req.url !== '/api/import-video') return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const host = req.headers.host || ''
    const id = req.headers['x-clipforge-job']
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')
    const origin = req.headers.origin
    if (!local || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
      || (origin && origin !== 'http://' + host && origin !== 'https://' + host)
      || typeof id !== 'string' || !/^[\da-f-]{36}$/.test(id)) {
      return json(res, 403, { error: 'Open ClipForge on localhost to use the local importer.' })
    }
    if (req.method === 'GET') return json(res, 200, jobs.get(id) || {})
    if (req.method !== 'POST' || !origin || req.headers['content-type'] !== 'application/json') {
      return json(res, 400, { error: 'Expected a same-origin JSON request.' })
    }
    let body = ''
    try {
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 16384) return json(res, 413, { error: 'This link is too long.' })
      }
      const { url, quality } = JSON.parse(body)
      if (typeof url !== 'string' || !url.trim()) throw new Error()
      body = JSON.stringify({ url, quality })
    } catch {
      return json(res, 400, { error: 'Paste a valid video URL.' })
    }
    if (jobs.size) return json(res, 409, { error: 'Another import is running. Wait for it to finish.' })
    jobs.set(id, { stage: 'Connecting to video host' })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('Import timed out. Try a lower resolution.')), 7200000)
    res.once('close', () => controller.abort())
    let dir: string | undefined
    try {
      dir = await mkdtemp(join(tmpdir(), 'clipforge-'))
      const { ready, title } = await download(root, dir, body, controller.signal, p => jobs.set(id, p))
      const file = join(dir, 'video.' + ready)
      const { size } = await stat(file)
      if (title) res.setHeader('X-Video-Title', encodeURIComponent(Array.from(title).slice(0, 120).join('')))
      res.writeHead(200, { 'Content-Type': mediaTypes[ready], 'Content-Length': size })
      await pipeline(createReadStream(file), res, { signal: controller.signal })
    } catch (error) {
      if (!res.destroyed && !res.headersSent) {
        json(res, 422, { error: error instanceof Error ? error.message : 'Import failed.' })
      }
    } finally {
      jobs.delete(id)
      clearTimeout(timer)
      if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 4 })
        .catch(() => console.warn('Could not remove temporary import directory', dir))
    }
  }
}

export function videoImporter(): Plugin {
  return {
    name: 'clipforge-local-video-import',
    configureServer(server) { server.middlewares.use(importHandler(server.config.root)) },
    configurePreviewServer(server) { server.middlewares.use(importHandler(server.config.root)) },
  }
}
