import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,        // listen on 0.0.0.0 so the port is reachable from the Mac
    port: 5175,
    strictPort: true,  // fail instead of drifting to another port
    proxy: {
      // Inside the container, localhost is the frontend itself. changeOrigin stays off,
      // so Django sees Host: localhost:5175, which matches the browser's Origin for CSRF.
      // It has to be the object form: Vite turns changeOrigin on for a plain string target.
      '/api': { target: 'http://backend:8000', changeOrigin: false },
    },
    // If saving a file doesn't trigger a reload inside Docker, add: watch: { usePolling: true }
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    // Vitest starts one worker per CPU less one: 13 here, at about 200 MB each. Docker's VM
    // has about 3 GB free, so a full run could push it out of memory, and the kernel then
    // kills the biggest process in it, which is the dev server. Four workers take about
    // 1 GB and the suite runs as fast as it does on more (8 s; 9 s on three).
    maxWorkers: 4,
  },
})
