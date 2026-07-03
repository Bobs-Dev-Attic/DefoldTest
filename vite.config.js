import { defineConfig } from 'vite';

// Static SPA build. Vercel serves the generated `dist/` directory.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2020',
    sourcemap: false,
  },
});
