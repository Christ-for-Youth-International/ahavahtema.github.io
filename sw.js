// Keeps the app's screens on the phone so it opens quickly. Data is never kept here: every request
// for data goes to Apps Script. Change the version below whenever the files change.
//
// V74 (safer): the app page itself is fetched fresh first (up to 4 seconds), and the phone's copy is
// used only if the internet is slow or off. Nothing here can ever leave the screen blank: if the phone's
// storage does not answer within 2 seconds, the request simply goes to the internet.
var C = 'ahavah-v74b';
var FILES = ['./', './index.html', './details.html', './config.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

function wait(ms, v) { return new Promise(function (res) { setTimeout(function () { res(v); }, ms); }); }
function fromCache(req) {
  return Promise.race([
    caches.open(C).then(function (c) { return c.match(req, { ignoreSearch: true }); }).catch(function () { return null; }),
    wait(2000, null)
  ]);
}
function save(req, r) { try { if (r && r.ok && !r.redirected) { var copy = r.clone(); caches.open(C).then(function (c) { c.put(req, copy); }).catch(function () {}); } } catch (e) {} }

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(function (c) { return c.addAll(FILES); }).catch(function () {}));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== C; }).map(function (k) { return caches.delete(k); })); })
    .catch(function () {}).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin) return;            // requests to Apps Script are never kept
  if (/[?&]reset\b/.test(u.search)) return;                                     // "repair" link: straight to the internet
  var page = req.mode === 'navigate' || /\.html$|\/$|config\.js$/.test(u.pathname);
  if (page) {
    // Fresh first; the phone's copy if the internet takes more than 4 seconds or fails.
    var net = fetch(req, { cache: 'no-store' }).then(function (r) { save(req, r); return r; });
    e.respondWith(Promise.race([net.catch(function () { return null; }), wait(4000, null)]).then(function (r) {
      if (r) return r;
      return fromCache(req).then(function (hit) { return hit || net; });
    }).catch(function () { return fetch(req); }));
    return;
  }
  // Pictures and the like: the phone's copy at once, refreshed in the background.
  e.respondWith(fromCache(req).then(function (hit) {
    var net = fetch(req).then(function (r) { save(req, r); return r; });
    return hit || net;
  }).catch(function () { return fetch(req); }));
});
