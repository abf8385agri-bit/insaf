'use strict';

// پوستهٔ برنامه و کتابخانه‌های لازم را پیش از قطع اینترنت ذخیره می‌کند.
const CACHE = 'insaf-shell-v84';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './NotoNastaliqUrdu-Regular.ttf',
  './NotoNastaliqUrdu-Bold.ttf'
];
const CDN = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);

    // فایل‌های اصلی برنامه باید حتماً ذخیره شوند؛ در غیر آن نسخه فعال نمی‌شود.
    await cache.addAll(CORE);

    // کتابخانه‌های نسخهٔ قبلی را پیش از پاک‌شدن کش قدیمی نگه می‌داریم.
    // دریافت CDN زمان محدود دارد تا نصب Service Worker در اینترنت ضعیف معطل نماند.
    for (const url of CDN) {
      const request = new Request(url, { mode: 'cors', credentials: 'omit' });
      try {
        const existing = await caches.match(request);
        if (existing) { await cache.put(request, existing.clone()); continue; }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2500);
        try {
          const response = await fetch(request, { signal: controller.signal });
          if (response && response.ok && response.type !== 'opaque') {
            await cache.put(request, response.clone());
          }
        } finally { clearTimeout(timeout); }
      } catch (error) {
        // نبودن موقت CDN نباید نصب پوستهٔ اصلی برنامه را متوقف کند.
        console.warn('Insaf: ذخیره کتابخانه آفلاین انجام نشد:', url, error);
      }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('insaf-shell-') && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // فایل‌های برنامه: اول از حافظه؛ اگر نبودند از اینترنت و سپس ذخیره.
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        if (request.mode === 'navigate') {
          const shell = await caches.match('./index.html');
          if (shell) return shell;
        }
        return new Response('این فایل هنوز در حافظهٔ آفلاین ذخیره نشده است.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // فقط کتابخانه‌های ثابت CDN ذخیره/ارائه شوند؛ درخواست‌های دیتابیس کش نمی‌شوند.
  if (url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type !== 'opaque') {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return new Response('کتابخانهٔ لازم در حافظهٔ آفلاین موجود نیست.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
  }
});
