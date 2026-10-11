import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // The dashboard is served at /dashboard by the main server, not at
  // the root — this tells Vite to build asset paths accordingly.
  base: '/dashboard/',
  server: {
    // While running `npm run dev` here, send any /api call through
    // to your real backend server instead of trying to find it here.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
