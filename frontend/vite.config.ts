import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8573',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, '')
      },
      '/enroll': {
        target: 'http://localhost:8573',
        changeOrigin: true
      },
      '/awp': {
        target: 'http://localhost:8573',
        changeOrigin: true
      },
      '/health': {
        target: 'http://localhost:8573',
        changeOrigin: true
      },
      '/static': {
        target: 'http://localhost:8573',
        changeOrigin: true
      }
    }
  }
}) 