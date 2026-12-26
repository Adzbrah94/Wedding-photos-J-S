const CACHE_NAME = 'js-wedding-v25';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './step1.png',
  './step2.png',
  './step3.png',
  './step4.png',
  './step5.png'
];
const SW_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbygs0qc9RDnsjllVM0c6ncViuX9AaUlTz0amANIspyC3iVDC12qDGrGQRtUziWuyGS5/exec';

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).catch(() => {})
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request))
  );
});

self.addEventListener('sync', event => {
  if (event.tag === 'upload-wedding-photos') {
    event.waitUntil(flushWeddingVaultInBackground());
  }
});

async function flushWeddingVaultInBackground() {
  const db = await new Promise((res, rej) => {
    const req = indexedDB.open('JSWeddingVault', 2);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  const items = await new Promise((res, rej) => {
    const req = db.transaction('photos', 'readonly').objectStore('photos').getAll();
    req.onsuccess = () => res(req.result || []);
    req.onerror = () => rej(req.error);
  });
  for (const it of items) {
    try {
      const res = await fetch(SW_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ data: it.dataUrl, fileName: it.fName, mimeType: it.mimeType })
      });
      const json = await res.json();
      if (json && json.success) {
        await new Promise(r => {
          const tx = db.transaction('photos', 'readwrite');
          tx.objectStore('photos').delete(it.id);
          tx.oncomplete = r;
        });
      }
    } catch (e) {}
  }
}
