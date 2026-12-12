import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
    chunkSizeWarningLimit: 1100,
    modulePreload: {
      resolveDependencies: (_, deps) => deps.filter(d => !/maplibre|Mapa2DFallback|Modal|displayQr/i.test(d)),
    },
    rollupOptions: {
      output: {
        manualChunks: {
          maplibre: ['maplibre-gl'],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 4380,
  },
});
