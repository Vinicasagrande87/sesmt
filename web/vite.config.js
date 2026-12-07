import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O Express serve o build em /app; no desenvolvimento, /api vai para o backend (porta 3000)
export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000', '/marca': 'http://localhost:3000', '/verificar': 'http://localhost:3000', '/fds': 'http://localhost:3000', '^/[a-z-]+\\.html$': 'http://localhost:3000' }
  }
});
