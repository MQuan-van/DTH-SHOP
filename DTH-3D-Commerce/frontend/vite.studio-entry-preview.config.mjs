import { mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import baseConfig from './vite.config.mjs';
export default mergeConfig(baseConfig, { build: { outDir: '../artifacts/studio-entry-preview-20261209/build', emptyOutDir: false, copyPublicDir: false,
  rollupOptions: { input: fileURLToPath(new URL('./studio-entry-preview.html', import.meta.url)) } } });
