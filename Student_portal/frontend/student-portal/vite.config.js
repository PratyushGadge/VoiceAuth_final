import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5177,
    strictPort: true,
    proxy: {
      '/deliveries': 'http://localhost:5002',
      '/me': 'http://localhost:5002',
      '/logout': 'http://localhost:5002',
    },
  },
});
