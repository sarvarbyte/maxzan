import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const backend = process.env.MAXZAN_API ?? 'http://127.0.0.1:8010'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // telefondan bir xil Wi-Fi orqali ochish uchun
    port: 5173,
    proxy: {
      '/api': backend,
      '/admin': backend,
      '/static': backend,
    },
  },
})
