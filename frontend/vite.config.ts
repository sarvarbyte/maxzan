import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const backend = process.env.MAXZAN_API ?? 'http://127.0.0.1:8010'
const proxy = { '/api': backend, '/admin': backend, '/static': backend }

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // telefondan bir xil Wi-Fi orqali ochish uchun
    port: 5173,
    proxy,
  },
  // `npm run preview`: production build'ni ham shu backend bilan ochish
  preview: { host: true, port: 4173, proxy },
})
