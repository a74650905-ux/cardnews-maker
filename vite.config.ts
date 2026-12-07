import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 처럼 하위 경로에 올려도 자산 경로가 깨지지 않도록 상대 경로를 쓴다.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
})
