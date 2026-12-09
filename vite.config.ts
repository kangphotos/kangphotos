import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Emits a zero-dependency, versioned offline Service Worker (dist/sw.js)
 * that precaches all Vite-built JS/CSS bundles, index.html, manifest, and PWA icons.
 */
function kangPhotosPwaPlugin(): Plugin {
  return {
    name: 'kangphotos-pwa-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const staticAssets = [
        './',
        './index.html',
        './manifest.webmanifest',
        './favicon.svg',
        './icons/icon-192.png',
        './icons/icon-512.png',
        './icons/icon-maskable-512.png',
        './icons/apple-touch-icon.png',
      ]

      const builtAssets = Object.keys(bundle)
        .filter((fileName) => !fileName.endsWith('.map') && fileName !== 'sw.js')
        .map((fileName) => `./${fileName}`)

      const precacheList = Array.from(new Set([...staticAssets, ...builtAssets]))
      const versionHash = createHash('sha256')
        .update(precacheList.join('|'))
        .digest('hex')
        .slice(0, 10)

      const swSource = `/* KangPhotos Offline Service Worker (${versionHash}) */
const APP_CACHE = 'kangphotos-app-${versionHash}';
const FONT_CACHE = 'kangphotos-fonts-v1';
const PRECACHE_URLS = ${JSON.stringify(precacheList, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key.startsWith('kangphotos-app-') && key !== APP_CACHE) {
              return caches.delete(key);
            }
            return Promise.resolve();
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache Google OAuth, Calendar, Gmail, Drive, or Firebase RTDB API traffic
  if (
    (url.hostname.endsWith('googleapis.com') &&
      url.hostname !== 'fonts.googleapis.com') ||
    url.hostname === 'accounts.google.com' ||
    url.hostname.endsWith('firebasedatabase.app') ||
    url.hostname.endsWith('firebaseio.com')
  ) {
    return;
  }

  // Google Fonts: cache-first with background refresh for offline typography
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached || fetchPromise;
      })
    );
    return;
  }

  // Only handle same-origin app requests below
  if (url.origin !== self.location.origin) return;

  // HTML page navigations: always revalidate with network (bypass GitHub Pages 10-min HTTP cache), fallback to cached index.html offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(new Request('./index.html', { cache: 'no-cache' }))
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(APP_CACHE);
          return (
            (await cache.match('./index.html')) ||
            (await cache.match('./')) ||
            new Response('KangPhotos đang ngoại tuyến.', { status: 503 })
          );
        })
    );
    return;
  }

  // Same-origin static assets (JS, CSS, icons, manifest): cache-first with network fallback
  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      } catch {
        return new Response('', { status: 504 });
      }
    })
  );
});
`

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource,
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), kangPhotosPwaPlugin()],
  base: process.env.GITHUB_ACTIONS ? '/kangphotos/' : '/',
})
