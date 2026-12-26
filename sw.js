// Keeps the app's screens on the phone so it opens quickly. Data is never kept here: every request
// for data goes to Apps Script. Change the version below whenever the files change.
//
// V123d: version bumped for the faster Log a meet-up.
// V123c: version bumped for the 📝 Send a report button at the top of Home.
// V123b: version bumped so phones take Log a meet-up beside Send a report and the President's main categories.
// V123: version bumped so every phone takes the review by category, Plan my areas and the meet-up form.
// V122: version bumped so every phone takes the new review list, "(you)" and the ministry report.
// V119: version bumped so every phone takes the new plan and quarterly review screens.
// V110: a blank page from the internet is never saved or shown over a good copy.
// V74 (safer): the app page itself is fetched fresh first (up to 4 seconds), and the phone's copy is
// used only if the internet is slow or off. Nothing here can ever leave the screen blank: if the phone's
// storage does not answer within 2 seconds, the request simply goes to the internet.
var C = 'ahavah-v123d';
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
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== C && k !== 'ahx-pref'; }).map(function (k) { return caches.delete(k); })); })
    .catch(function () {}).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin) return;            // requests to Apps Script are never kept
  if (/main-copy\.txt$/.test(u.pathname)) return;                             // the main-copy switch always comes fresh from GitHub
  if (/[?&]reset\b/.test(u.search)) return;                                     // "repair" link: straight to the internet
  var page = req.mode === 'navigate' || /\.html$|\/$|config\.js$/.test(u.pathname);
  if (page) {
    // Fresh first; the phone's copy if the internet takes more than 4 seconds or fails.
    // V110: a blank answer (e.g. while GitHub is publishing) is never kept and never shown when the phone has a good copy.
    var net = fetch(req, { cache: 'no-store' }).then(function (r) {
      if (!r || !r.ok) return r;
      return r.clone().text().then(function (t) {
        if (t && t.length > 500) { save(req, r); return r; }
        return fromCache(req).then(function (hit) { return hit || r; });
      });
    });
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

// V109: phone alerts (Firebase Cloud Messaging). The message carries a title, a text and a page to open.
self.addEventListener('push', function (e) {
  var d = {};
  try { var j = e.data ? e.data.json() : {}; d = j.data || (j.notification ? { title: j.notification.title, body: j.notification.body } : j) || {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || 'Ahavah Tema', body = d.body || '';
  // V111: each alert keeps its own place (tag), so five things are five alerts, not one replacing another.
  // V112: the number on the app icon (how many things today), where the phone allows it
  // V112b: unless this phone chose "No number", the alert sets the number (in "Needs you" mode the app corrects it when opened)
  // V112c: "alerts" (the default): each alert adds 1 to the number until the app is opened. "needs": the day's count. "off": none.
  var badgeP = caches.open('ahx-pref').then(function (c) {
    return c.match('/badge-mode').then(function (r) { return r ? r.text() : 'alerts'; }).then(function (m) {
      if (m === 'off' || !(self.navigator && self.navigator.setAppBadge)) return;
      if (m === 'needs') return self.navigator.setAppBadge(Number(d.badge) || 1);
      return c.match('/badge-count').then(function (r) { return r ? r.text() : '0'; }).then(function (t) {
        var n = (Number(t) || 0) + 1; return c.put('/badge-count', new Response(String(n))).then(function () { return self.navigator.setAppBadge(n); });
      });
    });
  }).catch(function () {});
  e.waitUntil(badgeP);
  e.waitUntil(self.registration.showNotification(title, { body: body, icon: './icon-192.png', badge: './icon-192.png', data: { url: d.url || './' }, tag: d.tag || ('ahavah-' + Date.now()) }));
});
// V111: a tap goes straight to the thing: a register page opens as it is; an app page opens the app at that place.
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  var mine = url.indexOf(self.registration.scope) === 0 || url.charAt(0) === '.' || url.charAt(0) === '?';
  if (!mine) { e.waitUntil(self.clients.openWindow ? self.clients.openWindow(url) : Promise.resolve()); return; }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) {
      if ('focus' in cs[i]) { cs[i].postMessage({ type: 'ahx-go', url: url }); return cs[i].focus(); }
    }
    return self.clients.openWindow ? self.clients.openWindow(url) : null;
  }));
});
