import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function inlineIndexForFileOpen() {
  return {
    name: 'inline-index-for-file-open',
    apply: 'build' as const,
    enforce: 'post' as const,
    closeBundle(error?: Error): void {
      if (error) return;
      const distDir = path.resolve(__dirname, 'dist');
      const htmlPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(htmlPath)) return;
      let html = fs.readFileSync(htmlPath, 'utf8');
      html = html.replace(/<link rel="modulepreload"[^>]*>\s*/g, '');
      html = html.replace(
        /<script type="module"([^>]*)\ssrc="([^"]+)"([^>]*)><\/script>/g,
        (match, before: string, src: string, after: string) => {
          const rel = src.replace(/^\.\//, '').replace(/^\//, '');
          const jsPath = path.join(distDir, rel);
          if (!fs.existsSync(jsPath)) return match;
          const code = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
          return `<script type="module"${before}${after}>\n${code}\n</script>`;
        },
      );
      fs.writeFileSync(htmlPath, html);
    },
  };
}

export default defineConfig(() => {
  return {
    // 相對路徑，GitHub Pages 專案站（/order/）與直接開啟 index.html 才能載入腳本、樣式與圖片。
    base: './',
    build: {
      cssCodeSplit: false,
      modulePreload: false,
      rolldownOptions: {
        output: {
          codeSplitting: false,
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      inlineIndexForFileOpen(),
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
