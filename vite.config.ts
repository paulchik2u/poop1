import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    sourcemap: true,
    minify: 'terser'
  },
  server: {
    port: 3000,
    open: true
  },
  resolve: {
    alias: {
      '@core': '/src/core',
      '@renderer': '/src/renderer',
      '@world': '/src/world',
      '@entities': '/src/entities',
      '@player': '/src/player',
      '@physics': '/src/physics',
      '@workers': '/src/workers'
    }
  },
  worker: {
    format: 'es'
  }
});
