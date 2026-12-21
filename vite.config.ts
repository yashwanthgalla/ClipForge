import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { spawn } from 'child_process'
import path from 'path'
import fs from 'fs'

function youtubeDownloaderPlugin(): Plugin {
  return {
    name: 'youtube-downloader-plugin',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/download-youtube')) {
          return next()
        }

        // Disable socket timeout for long YouTube downloads
        if (req.socket) {
          req.socket.setTimeout(0)
        }
        if (res.socket) {
          res.socket.setTimeout(0)
        }

        try {
          const reqUrl = new URL(req.url, 'http://localhost:5173')
          const videoUrl = reqUrl.searchParams.get('url')

          if (!videoUrl) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ success: false, error: 'Please provide a valid YouTube URL.' }))
            return
          }

          const outputDir = path.resolve(process.cwd(), 'public/downloads')
          if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true })
          }

          const scriptPath = path.resolve(process.cwd(), 'server/download_yt.py')
          const pythonBin = process.env.PYTHON_BIN || 'python'

          console.log(`[YouTube API] Received request for URL: ${videoUrl}`)
          const child = spawn(pythonBin, [scriptPath, videoUrl, outputDir], {
            shell: true,
          })

          let stdout = ''
          let stderr = ''

          child.stdout.on('data', (d) => {
            stdout += d.toString()
          })

          child.stderr.on('data', (d) => {
            stderr += d.toString()
          })

          child.on('close', (code) => {
            res.setHeader('Content-Type', 'application/json')
            console.log(`[YouTube API] yt-dlp process exited with code ${code}`)

            try {
              const lines = stdout.trim().split('\n').map((l) => l.trim()).filter(Boolean)
              let parsedResult = null
              for (let i = lines.length - 1; i >= 0; i--) {
                if (lines[i].startsWith('{') && lines[i].endsWith('}')) {
                  try {
                    parsedResult = JSON.parse(lines[i])
                    break
                  } catch (e) {}
                }
              }

              if (parsedResult && parsedResult.success) {
                res.statusCode = 200
                res.end(JSON.stringify(parsedResult))
              } else {
                res.statusCode = 500
                const errorMsg =
                  (parsedResult && parsedResult.error) ||
                  stderr ||
                  stdout ||
                  'Unknown error downloading YouTube video.'
                res.end(JSON.stringify({ success: false, error: errorMsg }))
              }
            } catch (err: any) {
              res.statusCode = 500
              res.end(JSON.stringify({ success: false, error: err.message || 'Failed to process YouTube download.' }))
            }
          })
        } catch (err: any) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ success: false, error: err.message || 'Server error' }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    youtubeDownloaderPlugin(),
  ],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
})
