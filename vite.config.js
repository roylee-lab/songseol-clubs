import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1200 },
  server: {
    // changeOrigin: false → 원래 주소(Host)를 그대로 넘겨서 서버의 출처 확인을 통과
    proxy: { '/api': { target: `http://localhost:${process.env.API_PORT || 3001}`, changeOrigin: false } },
  },
});
