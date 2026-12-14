import { mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import baseConfig from './vite.config.mjs';

// Separate preview build. The normal app's entry/configuration remain unchanged.
export default mergeConfig(baseConfig, {
  build: {
    outDir: '../artifacts/studio-industrial-preview-20261209/build',
    emptyOutDir: false,
    copyPublicDir: false,
    rollupOptions: { input: fileURLToPath(new URL('./studio-industrial-preview.html', import.meta.url)) },
  },
});
