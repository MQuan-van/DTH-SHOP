import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  root, configFile: false, envFile: false,
  plugins: [react()], publicDir: fileURLToPath(new URL('../../frontend/public/', import.meta.url)),
  resolve: { dedupe: ['react', 'react-dom', 'three', '@react-three/fiber'] },
  cacheDir: root + '.vite-cache',
  server: { host: '127.0.0.1', port: 5186, strictPort: true, fs: { allow: [fileURLToPath(new URL('../../', import.meta.url))] } },
  build: { outDir: root + 'dist', emptyOutDir: true, copyPublicDir: false, chunkSizeWarningLimit: 1200 },
});
