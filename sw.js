const CACHE = "pointage-dibal-v8";

const FICHIERS = [
    "./",
    "./index.html",
    "./app.js",
    "./manifest.webmanifest"
];

// Installation : préparer le nouveau cache sans toucher aux données utilisateur.
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE)
            .then(cache => cache.addAll(FICHIERS))
            .then(() => self.skipWaiting())
    );
});

// Activation : supprimer les anciens caches et prendre le contrôle des pages.
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key.startsWith("pointage-dibal-") && key !== CACHE)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// Consultation : utiliser le cache V6, puis le réseau si nécessaire.
self.addEventListener("fetch", event => {
    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    // Ne pas intercepter les requêtes vers d'autres sites.
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        caches.open(CACHE).then(async cache => {
            const cached = await cache.match(request);

            if (cached) return cached;

            try {
                const response = await fetch(request);

                if (response && response.ok) {
                    await cache.put(request, response.clone());
                }

                return response;
            } catch (error) {
                if (request.mode === "navigate") {
                    return cache.match("./index.html");
                }

                throw error;
            }
        })
    );
});
