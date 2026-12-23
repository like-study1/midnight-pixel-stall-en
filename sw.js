/* 《深夜像素排档：终极版 v4.0》离线服务：页面/脚本优先取最新（Network-First），图片音效本地优先 */
const CACHE_NAME = 'midnight-pixel-stall-definitive-v4.0.3';

const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './audio.js',
  './storage.js',
  './manifest.webmanifest',
  './fonts/NotoSansSC-Definitive.ttf',
  './core/atlas-meta.js',
  './core/config.js',
  './core/v3-data.js',
  './core/v4-data.js',
  './core/v4-fx.js',
  './core/pixel-sprites.js',
  './core/renderer.js',
  './core/engine.js',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/cover.png',
  './assets/sprites/pixel-atlas.png',
  './assets/sprites/tavern-bg.png',
  './assets/sprites/tavern-bg-neon.png',
  './assets/sprites/tavern-bg-canal.png',
  './assets/sprites/tavern-bg-skyline.png',
  './assets/audio/bgm.mp3',
  './assets/audio/bell.mp3',
  './assets/audio/clean.mp3',
  './assets/audio/coin.mp3',
  './assets/audio/finish.mp3',
  './assets/audio/perfect.mp3',
  './assets/audio/pour.mp3',
  './assets/audio/refill.mp3',
  './assets/audio/serve.mp3',
  './assets/audio/sizzle.mp3',
  './assets/audio/trash.mp3',
  './assets/audio/warn.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function isCodeOrDocRequest(req, url) {
  if (req.mode === 'navigate') return true;
  if (url.pathname.endsWith('/')) return true;
  return /\.(html|css|js|mjs|webmanifest)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML / CSS / JS / Manifest: Network-First（联网刷新立刻生效，断网自动回退缓存）
  if (isCodeOrDocRequest(req, url)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') return caches.match('./index.html');
            return new Response('', { status: 503, statusText: 'Offline' });
          })
        )
    );
    return;
  }

  // 图片 / 音效 / 字体: Cache-First（断网秒开）
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
