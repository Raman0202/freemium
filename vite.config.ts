import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { CSP } from './src/lib/security.ts'

export default defineConfig({
  base: './', // relative asset paths, so it works under /<repo>/ on GitHub Pages
  plugins: [react(), {
    name: 'csp', apply: 'build', // the dev server needs inline scripts
    transformIndexHtml: { order: 'post', handler: (html) => html.replace('<meta charset="UTF-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`) },
  }],
  build: { chunkSizeWarningLimit: 900, assetsInlineLimit: 0 }, // no data: files, which the policy in security.ts blocks
  // The project sits on /mnt/c, where WSL gets no file-change events, so watch by polling.
  server: { watch: { usePolling: true, interval: 500 } },
})
