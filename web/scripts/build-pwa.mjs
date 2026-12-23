import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const files = ['/', '/index.html', '/manifest.webmanifest', '/apple-touch-icon.png', '/pwa-192.png', '/pwa-512.png'];
for (const file of await readdir('dist/assets')) {
  if (/\.(js|css)$/.test(file)) files.push(`/assets/${file}`);
}
const version = createHash('sha256').update(await readFile('dist/index.html')).update(files.join('|')).digest('hex').slice(0, 16);
await writeFile('dist/sw.js', `
const CACHE = 'barberia-shell-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('barberia-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
  } else if (FILES.includes(url.pathname)) {
    event.respondWith(caches.match(request).then(hit => hit || fetch(request)));
  }
});
`);
console.log(`PWA preparada: ${files.length} recursos estáticos. Los datos de clientes no se guardan en la caché del service worker.`);
