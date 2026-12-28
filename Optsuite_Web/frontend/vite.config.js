import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './', // relative URLs, so the site works from any folder
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    strictPort: true,
    // the reader's Python files are imported from the repository's own folders, so there is one copy of them
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] },
  },
})
