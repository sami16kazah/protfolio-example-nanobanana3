import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      // The 2027 layered design is the home page; the previous design lives at /classic.html.
      // 2027.html and 2027/ only redirect to the home page so older links keep working.
      input: {
        main: 'index.html',
        classic: 'classic.html',
        legacy2027: '2027.html',
        legacy2027Dir: '2027/index.html',
      },
    },
  },
});
