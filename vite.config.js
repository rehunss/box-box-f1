import { readFileSync } from 'node:fs';
import { defineConfig, transformWithEsbuild } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '0.13.0'),
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/node_modules/three/')) return 'vendor-three';
          if (
            normalized.includes('/node_modules/trystero/') ||
            normalized.includes('/node_modules/@nostr-dev-kit/') ||
            normalized.includes('nostr') ||
            normalized.includes('torrent')
          ) {
            return 'vendor-net';
          }
          // Keep React, React DOM, R3F, and all their transitive deps together
          // to prevent Rollup circular chunk init failures (React 19).
          return 'vendor-react';
        },
      },
    },
  },
  plugins: [{
    name: 'react-jsx',
    async transform(code, id) {
      const cleanId = id.split('?')[0];
      if (cleanId.endsWith('.jsx')) {
        return transformWithEsbuild(code, cleanId, { loader: 'jsx', jsx: 'automatic' });
      }
    },
  }],
});
