import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// VB_PORT / VB_WEB_PORT let the e2e run beside a normal `npm run dev`.
const target = `http://127.0.0.1:${process.env.VB_PORT || 8787}`;

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.VB_WEB_PORT || 5173),
    strictPort: true,
    proxy: { '/api': target, '/files': target },
  },
});
