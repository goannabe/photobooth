import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Cameras only work on https:// or localhost. For testing from another device
// (or a port-forwarded partner), run with HTTPS=1 to serve a self-signed cert.
const https = process.env.HTTPS === '1'

export default defineConfig({
  plugins: [react(), ...(https ? [basicSsl()] : [])],
  // Only imported when someone dresses up; without this, dev reloads the page mid-booth.
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
  server: {
    host: https ? true : 'localhost',
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: true,
    // The production preview is what gets port-forwarded / tunnelled, so it
    // must answer to whatever hostname your partner uses (public IP, DDNS
    // name, tunnel URL). It only serves the static build.
    allowedHosts: true,
  },
})
