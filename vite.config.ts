import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      // The current portfolio (/), the 2027 layered design (/2027.html) and a /2027/ redirect to it.
      input: {
        main: 'index.html',
        design2027: '2027.html',
        design2027Redirect: '2027/index.html',
      },
    },
  },
});
