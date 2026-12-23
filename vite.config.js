import { defineConfig } from 'vite';

export default defineConfig({
  base: '/alien-evo-3d/',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
