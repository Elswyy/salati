const CACHE = 'salati-v5';

const SHELL = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './prayer.js',
    './manifest.webmanifest',
    './backdrop.jpg',
    './adhan.mp3',
    './ayah.mp3',
    './amiri-700.woff2',
    './cairo-400.woff2',
    './cairo-600.woff2',
    './cairo-700.woff2',
    './icon-192.png',
    './icon-512.png',
    './icon-maskable-512.png',
    './apple-touch-icon-180.png',
    './favicon-32.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => Promise.all(SHELL.map((url) => (
                fetch(new Request(url, { cache: 'reload' }))
                    .then((response) => {
                        if (response.ok) return cache.put(url, response);
                        return null;
                    })
                    .catch(() => null)
            ))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/')) {
        event.respondWith(
            fetch(new Request(request.url, { cache: 'reload', credentials: 'same-origin' }))
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
                    return response;
                })
                .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
        );
        return;
    }

    event.respondWith(
        caches.match(request).then((hit) => {
            const network = fetch(new Request(request, { cache: 'reload' }))
                .then((response) => {
                    if (response.ok && response.type === 'basic') {
                        const copy = response.clone();
                        caches.open(CACHE).then((cache) => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => hit);
            return hit || network;
        })
    );
});
