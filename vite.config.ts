import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // relative asset paths, so it works under /<repo>/ on GitHub Pages
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900 },
  // The project sits on /mnt/c, where WSL gets no file-change events, so watch by polling.
  server: { watch: { usePolling: true, interval: 500 } },
})
