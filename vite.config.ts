import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'

const mimePlugin = {
  name: 'configure-mimes',
  configureServer(server: any) {
    server.middlewares.use((req: any, res: any, next: any) => {
      const urlPath = req.url?.split('?')[0] || '';
      if (urlPath.endsWith('.mjs') || urlPath.endsWith('.wasm')) {
        // Resolve path to public folder
        const filePath = path.join(__dirname, 'public', urlPath);
        if (fs.existsSync(filePath)) {
          const mimeType = urlPath.endsWith('.mjs') ? 'application/javascript' : 'application/wasm';
          res.setHeader('Content-Type', mimeType);
          res.end(fs.readFileSync(filePath));
          return; // Bypasses Vite's compiler middleware
        }
      }
      next();
    });
  },
  configurePreviewServer(server: any) {
    server.middlewares.use((req: any, res: any, next: any) => {
      const urlPath = req.url?.split('?')[0] || '';
      if (urlPath.endsWith('.mjs') || urlPath.endsWith('.wasm')) {
        const filePath = path.join(__dirname, 'public', urlPath);
        if (fs.existsSync(filePath)) {
          const mimeType = urlPath.endsWith('.mjs') ? 'application/javascript' : 'application/wasm';
          res.setHeader('Content-Type', mimeType);
          res.end(fs.readFileSync(filePath));
          return; // Bypasses Vite's compiler middleware
        }
      }
      next();
    });
  }
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    mimePlugin
  ],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
})

