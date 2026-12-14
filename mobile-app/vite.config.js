import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

function stripCrossOrigin() {
  return {
    name: 'strip-crossorigin',
    transformIndexHtml(html) {
      return html.replaceAll(' crossorigin', '');
    },
  };
}

function webBuildPlugin() {
  const id = new Date().toISOString();
  return {
    name: 'web-build-id',
    config() {
      return { define: { __WEB_BUILD__: JSON.stringify(id) } };
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build.json',
        source: JSON.stringify({ id }),
      });
    },
  };
}

export default defineConfig(({ command }) => ({
  // The website is served from /app/. The installed phone app serves the same
  // files from its own root, so the built links stay relative to the page.
  base: command === 'serve' ? '/app/' : './',
  build: {
    modulePreload: false,
  },
  plugins: [
    webBuildPlugin(),
    stripCrossOrigin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: 'index.html',
        navigateFallbackAllowlist: [/^\/app/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      manifest: {
        id: '/app/',
        name: 'Organic Africa',
        short_name: 'Organic',
        description: 'Organic Africa field app',
        theme_color: '#6e7330',
        background_color: '#f5f6f0',
        display: 'standalone',
        start_url: '/app/',
        scope: '/app/',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
}));