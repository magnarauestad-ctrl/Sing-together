"use strict";

const cachePrefix = `samspill-shell:${self.registration.scope}:`;
const cacheName = `${cachePrefix}v15`;
const shellFiles = [
  "./",
  "./index.html",
  "./style.css",
  "./chord-diagrams.css",
  "./chord-diagrams.js",
  "./presentation.js",
  "./presentation-fit.js",
  "./presentation.html",
  "./presentation-screen.js",
  "./presentation.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./vendor/pdfjs/legacy/build/pdf.min.mjs",
  "./vendor/pdfjs/legacy/build/pdf.worker.min.mjs",
  "./vendor/pdfjs/assets.json"
];
const shellUrls = new Set(shellFiles.map(path => new URL(path, self.registration.scope).href));
const indexUrl = new URL("./index.html", self.registration.scope).href;
const scopeUrl = new URL(self.registration.scope);
const pdfAssetsPath = new URL("./vendor/pdfjs/", scopeUrl).pathname;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const response = await fetch("./vendor/pdfjs/assets.json");
    if (!response.ok) throw new Error("The PDF resources could not be loaded.");
    const assets = await response.json();
    if (!Array.isArray(assets) || !assets.every(path => typeof path === "string" && path.startsWith("./vendor/pdfjs/"))) {
      throw new Error("The PDF resource list is invalid.");
    }
    const cache = await caches.open(cacheName);
    await cache.addAll([...shellFiles, ...assets]);
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.hash = "";
  const appNavigation = request.mode === "navigate" && url.origin === scopeUrl.origin &&
    (url.pathname === scopeUrl.pathname || url.pathname === new URL(indexUrl).pathname);
  const pdfAsset = url.origin === scopeUrl.origin && url.pathname.startsWith(pdfAssetsPath);
  if (!appNavigation && !pdfAsset && !shellUrls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(appNavigation ? indexUrl : request);
    return cached || fetch(request);
  })());
});
