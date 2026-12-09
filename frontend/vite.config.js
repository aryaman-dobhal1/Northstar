import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // three.js is loaded only on the landing page, in its own lazy chunk.
  build: { chunkSizeWarningLimit: 600 },
})
