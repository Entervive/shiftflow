import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Wersja przeglądarkowa (PWA) działa w pełni offline — aplikacja mobilna
      // pracowników nie potrzebuje serwera ani konta, a grafik trzyma na telefonie.
      // Service workera rejestrujemy ręcznie w src/main.tsx (pomijając Tauri),
      // dlatego wtyczce ustawiamy injectRegister: false.
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
        manifest: {
          name: 'ShiftFlow — Grafik pracy',
          short_name: 'ShiftFlow',
          description:
            'Uniwersalna aplikacja dla firm i pracowników: tworzenie grafiku, podgląd planu dnia, przypomnienia i eksport do kalendarza (.ics) oraz PDF.',
          lang: 'pl-PL',
          start_url: '/?view=mobile',
          scope: '/',
          id: 'shiftflow-app',
          display: 'standalone',
          orientation: 'portrait-primary',
          background_color: '#fafafa',
          theme_color: '#1e3a8a',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Nawigacja: sieć najpierw, cache jako zapasowa. Dzięki temu po
          // aktualizacji aplikacji użytkownik dostaje świeżą wersję, ale przy
          // braku sieci aplikacja i tak się otworzy.
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2}'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          // Dane grafiku są prywatne — nigdy nie trafią do współdzielonego
          // cache HTTP, a jedynie do pamięci urządzenia (localStorage).
          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.destination === 'font',
              handler: 'CacheFirst',
              options: {
                cacheName: 'shiftflow-fonts',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
          ],
        },
        devOptions: {
          // W trybie deweloperskim PWA przeszkadza w debugowaniu HMR,
          // więc service worker uruchamiamy tylko w buildzie produkcyjnym.
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': rootDir,
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Stały port wymagany przez `tauri.conf.json` (devUrl) i `tauri android dev`.
      port: 3000,
      strictPort: true,
    },
  };
});
