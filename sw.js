/* QG de la famille : cache de l'appli pour l'ouverture hors ligne. Les données (api.php) ne passent jamais par ici. */
const CACHE = 'qg-shell-v5';
const SHELL = ['./', 'index.html', 'app.css', 'js/recettes.js', 'js/donnees.js', 'js/ecrans.js', 'js/maison.js', 'js/courses.js', 'js/agenda.js', 'js/reglages.js', 'js/securite.js', 'js/envoi.js',
  'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'fonts/fraunces-latin-600-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('api.php') || u.pathname.endsWith('version.json') || u.pathname.endsWith('setup.php')) return;
  if (r.mode === 'navigate' || u.pathname.endsWith('index.html')) {          // page : réseau d'abord, cache en secours
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put('index.html', cp)); return res; }).catch(() => caches.match('index.html').then(m => m || caches.match('./'))));
    return;
  }
  if (/\.(js|css)$/.test(u.pathname)) {                                         // code : réseau d'abord aussi, rangé sans le ?v= pour ne garder que la dernière version
    const key = u.origin + u.pathname;
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(key, cp)); } return res; }).catch(() => caches.match(key).then(m => m || Response.error())));
    return;
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; })));
});

/* --- Notifications push : le serveur envoie un push vide, on va chercher le message (session de l'appareil) --- */
async function devId(ep) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ep));
  return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
}
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let m = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        const r = await fetch('api.php?action=push_pull', { method: 'POST', credentials: 'same-origin',
          headers: { 'X-QG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ id: await devId(sub.endpoint) }) });
        if (r.ok) m = (await r.json()).msg;
      }
    } catch (_) {}
    const o = m || { t: '🏠 Le QG de la famille', b: 'Du nouveau dans le QG', tag: 'qg-misc' };
    await self.registration.showNotification(o.t, { body: o.b, tag: o.tag || undefined, renotify: !!o.tag,
      icon: 'icon-192.png', badge: 'icon-192.png', data: { u: './' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow((e.notification.data && e.notification.data.u) || './');
  }));
});
