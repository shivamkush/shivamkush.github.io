import { defineConfig } from 'vite';

// Relative base so the build works at a user site, a project site or a custom domain.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
