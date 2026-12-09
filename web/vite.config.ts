import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const host = process.env.TAURI_DEV_HOST
const syncthingTarget = process.env.SYNCTHING_URL || 'http://127.0.0.1:8384'

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), tailwindcss()],
  define: { 'import.meta.env.SYNCTHING_URL': JSON.stringify(syncthingTarget.replace(/\/+$/, '')) },

  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },

  // Tauri 开发与构建专用选项：固定端口，不清空控制台
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    proxy: {
      '/manager-api': {
        target: process.env.SYNCTHING_MANAGER_URL || 'http://127.0.0.1:18484',
        changeOrigin: true,
        rewrite: (url) => url.replace(/^\/manager-api/, ''),
      },
      '/syncthing-api/rest/': {
        target: syncthingTarget,
        changeOrigin: true,
        rewrite: (url) => url.replace(/^\/syncthing-api/, ''),
      },
    },
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
}))
