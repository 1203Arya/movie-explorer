const CACHE_NAME = "movie-explorer-v2";
const APP_SHELL = [
    "./",
    "./index.html",
    "./favorites.html",
    "./about.html",
    "./contact.html",
    "./how-it-works.html",
    "./style.css",
    "./script.js",
    "./manifest.json",
    "./icons/icon-192.svg",
    "./icons/icon-512.svg"
];

self.addEventListener("install", function (event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
            return cache.addAll(APP_SHELL);
        })
    );
    self.skipWaiting();
});

self.addEventListener("activate", function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(
                keys.map(function (key) {
                    if (key !== CACHE_NAME) {
                        return caches.delete(key);
                    }
                    return Promise.resolve();
                })
            );
        })
    );
    self.clients.claim();
});

self.addEventListener("fetch", function (event) {
    if (event.request.method !== "GET") return;

    const requestUrl = new URL(event.request.url);
    const isHttp = requestUrl.protocol === "http:" || requestUrl.protocol === "https:";
    if (!isHttp) return;

    if (requestUrl.origin === self.location.origin && !requestUrl.pathname.startsWith("/api/")) {
        event.respondWith(
            caches.match(event.request).then(function (cachedResponse) {
                const networkFetch = fetch(event.request)
                    .then(function (networkResponse) {
                        const responseClone = networkResponse.clone();
                        caches.open(CACHE_NAME).then(function (cache) {
                            cache.put(event.request, responseClone);
                        });
                        return networkResponse;
                    })
                    .catch(function () {
                        return cachedResponse || caches.match("./index.html");
                    });

                return cachedResponse || networkFetch;
            })
        );
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then(function (networkResponse) {
                return networkResponse;
            })
            .catch(function () {
                return new Response(
                    JSON.stringify({
                        Response: "False",
                        Error: "You appear to be offline. Reconnect to search live data."
                    }),
                    {
                        headers: {
                            "Content-Type": "application/json"
                        }
                    }
                );
            })
    );
});
