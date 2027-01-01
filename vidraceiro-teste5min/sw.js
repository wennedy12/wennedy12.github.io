/* Vidraceiro PWA — service worker
   Rede primeiro para os arquivos do app (atualizacao chega na hora); cache como reserva offline.
   Fontes do Google: cache em tempo de execução quando houver rede. */
var CACHE = "vidraceiro5min-v10";
var ASSETS = [
  "./",
  "./index.html",
  "./hark.css",
  "./hark-hero.css",
  "./hark.js",
  "./manifest.json",
  "./backup-orcamentos.js",
  "./icons/icon.svg",
  "./icons/icon-maskable.svg"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        // So apaga caches antigos DESTA versao de teste (mesma origem
        // dos outros links: nao mexer nos caches deles nem no do selo).
        if (key.indexOf("vidraceiro5min-") === 0 && key !== CACHE &&
            key !== "vidraceiro5min-selo-cache-v1") return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url = new URL(req.url);

  // Fontes do Google: rede primeiro, guarda no cache para uso offline.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req);
      })
    );
    return;
  }

  // Arquivos do próprio app: rede primeiro (para a atualização chegar),
  // cache como reserva quando estiver offline.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          // Navegação offline sem cache da página: cai para o index.
          if (req.mode === "navigate") return caches.match("./index.html");
        });
      })
    );
  }
  // Demais origens (ex.: wa.me): deixa a rede responder normalmente.
});
