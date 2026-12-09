const CACHE_NAME = 'g0111-falling-blocks-v2';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles/main.css',
  './manifest.webmanifest',
  './assets/icon.svg',
  './src/main.js',
  './src/audio/soundEngine.js',
  './src/engine/achievements.js',
  './src/engine/constants.js',
  './src/engine/gameEngine.js',
  './src/engine/hintAdvisor.js',
  './src/engine/levels.js',
  './src/engine/pieces.js',
  './src/engine/storage.js',
  './src/engine/themes.js',
  './src/input/inputController.js',
  './src/render/canvasRenderer.js',
  './src/render/particles.js',
  './src/ui/uiController.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
