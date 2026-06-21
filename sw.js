const CACHE_NAME = 'gate-mock-test-v1';
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './import.html',
    './history.html',
    './analytics.html',
    './exam.html',
    './results.html',
    './bank.html',
    './manifest.json',
    './css/variables.css',
    './css/base.css',
    './css/components.css',
    './css/dashboard.css',
    './css/import.css',
    './css/exam.css',
    './css/results.css',
    './js/db.js',
    './js/store.js',
    './js/theme.js',
    './js/utils.js',
    './js/test-generator.js',
    './js/dashboard.js',
    './js/import.js',
    './js/exam-engine.js',
    './js/exam-ui.js',
    './js/history.js',
    './js/analytics.js',
    './js/results.js',
    './js/bank.js',
    './assets/sample-test.json'
];

// Install Event
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(ASSETS_TO_CACHE);
        })
    );
    self.skipWaiting();
});

// Activate Event
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
    self.clients.claim();
});

// Fetch Event (Network First, falling back to cache)
self.addEventListener('fetch', event => {
    // Only handle GET requests
    if (event.request.method !== 'GET') return;
    
    // Ignore external requests (e.g. Google Fonts) or let them pass through
    if (!event.request.url.startsWith(self.location.origin)) {
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then(networkResponse => {
                // Clone and cache the new response
                const responseClone = networkResponse.clone();
                caches.open(CACHE_NAME).then(cache => {
                    cache.put(event.request, responseClone);
                });
                return networkResponse;
            })
            .catch(() => {
                // If network fails, return cached response
                return caches.match(event.request);
            })
    );
});
