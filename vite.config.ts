import { defineConfig } from 'vite'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import renderer from 'vite-plugin-electron-renderer'
import electron from 'vite-plugin-electron'

export default defineConfig({
  plugins: [
    react(),
    renderer(),
    electron({
      entry: [
        'electron/main.ts',
        'electron/preload.ts'
      ],
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5175,
    strictPort: true,
  }
})
