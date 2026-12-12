import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html'), controller: resolve(__dirname, 'controller.html'), download: resolve(__dirname, 'download/index.html'), tv: resolve(__dirname, 'tv/index.html') },
    },
  },
  server: { host: true },
  plugins: [
    {
      // pages in sub-folders need the PWA manifest path one level up
      name: 'fix-subpage-manifest',
      apply: 'build',
      configResolved(c) { this.outDir = c.build.outDir; },
      closeBundle() {
        for (const sub of ['download', 'tv']) {
          const f = resolve(__dirname, this.outDir || 'dist', sub, 'index.html');
          if (existsSync(f)) writeFileSync(f, readFileSync(f, 'utf8').replace('href="./manifest.webmanifest"', 'href="../manifest.webmanifest"'));
        }
      },
    },
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'מטבח בלגן',
        short_name: 'מטבח בלגן',
        description: 'משחק בישול שיתופי לכל המשפחה',
        lang: 'he',
        dir: 'rtl',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        orientation: 'any',
        background_color: '#fdf3e1',
        theme_color: '#e8483b',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,json,woff2}'],
        cleanupOutdatedCaches: true,
        navigateFallback: null,
      },
    }),
  ],
});
