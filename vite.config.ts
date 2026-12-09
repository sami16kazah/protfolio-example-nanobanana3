import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      // Two pages: the current portfolio (/) and the 2027 layered design (/2027/).
      input: {
        main: 'index.html',
        design2027: '2027/index.html',
      },
    },
  },
});
