// 圏外でも開けるように、アプリ本体をスマホに置く。予定のデータは扱わない
var APP = 'et-app-f6941914480a', PY = 'et-pyodide-314.0.8', FILES = ["./", "app-26ce83efab3e.zip", "app.css", "app.js", "icon.png", "page.css", "page.js", "worker.js"], PYFILES = ["pyodide-314.0.8/pyodide.mjs", "pyodide-314.0.8/pyodide.asm.mjs", "pyodide-314.0.8/pyodide.asm.wasm", "pyodide-314.0.8/python_stdlib.zip", "pyodide-314.0.8/pyodide-lock.json"];
self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    await (await caches.open(APP)).addAll(FILES.map(function (f) { return new Request(f, { cache: 'no-cache' }); }));
    var py = await caches.open(PY);
    for (var f of PYFILES) if (!await py.match(f)) await py.add(f);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return (/^et-app-/.test(k) && k !== APP) || (/^et-pyodide/.test(k) && k !== PY); }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// 通知(PCが送る)。押すと申込ページ(なければアプリ)を開く
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title || 'EventTracker', { body: d.body || '', tag: d.tag || undefined, data: { url: d.url || '' } }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var u = e.notification.data && e.notification.data.url;
  e.waitUntil(self.clients.openWindow(/^https?:\/\//.test(u || '') ? u : self.registration.scope));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') === 0) return;
  e.respondWith((async function () {
    var to = e.request.mode === 'navigate' ? './' : e.request;
    return await (await caches.open(APP)).match(to) || await (await caches.open(PY)).match(to) || fetch(e.request);
  })());
});
