import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/empire-quest/',
  plugins: [react()],
  server: {
    port: 3000,
    host: true,
  },
  resolve: {
    alias: {
      '@': '/opt/sandbox/workspace/empire-quest/src',
      '@data': '/opt/sandbox/workspace/empire-quest/data',
    },
  },
});