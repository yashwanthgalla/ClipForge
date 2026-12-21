import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { videoImporter } from './server/importPlugin.ts'

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    videoImporter(),
  ],
  server: {
    watch: { ignored: ['**/.venv/**'] },
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
})
