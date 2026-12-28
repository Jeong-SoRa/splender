import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const SERVER = process.env.SPLENDER_SERVER ?? 'http://localhost:3001';

/** base './': 빌드 결과를 Cafe24 같은 정적 호스팅의 어느 폴더에 올려도 동작하게 상대 경로로 만든다 */
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    proxy: {
      '/socket.io': { target: SERVER, ws: true },
      '/api': { target: SERVER },
    },
  },
});
