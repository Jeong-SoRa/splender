import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

/** 사보타지 한 화면 버전만 정적 빌드 (서버 필요 없음) → dist-mine */
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist-mine',
    rollupOptions: { input: resolve(__dirname, 'mine.html') },
  },
});
