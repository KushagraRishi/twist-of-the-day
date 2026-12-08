import { defineConfig } from 'vite';
export default defineConfig({
  root: 'src/client',
  base: './',
  build: { outDir: '../../dist/client', emptyOutDir: true, target: 'es2022' },
  server: { port: 5199, strictPort: true },
});
