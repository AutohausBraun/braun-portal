import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // Lokal liegen API und Anmeldung hinter derselben Adresse wie die Oberfläche.
    proxy: {
      '/api': 'http://localhost:8787',
      '/auth/v1': { target: 'http://localhost:9999', rewrite: (path) => path.replace(/^\/auth\/v1/, '') },
    },
  },
})
