// Legt die kleine App beim ersten Besuch ab. Das große Aussprachepaket lädt app.js nur auf Wunsch.
const HUELLE = 'huelle-9';
const DATEIEN = ['./', 'index.html', 'test.html', 'trainer.js', 'trainer/inhalt.json', 'style.css', 'app.js', 'pruefer.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'schrift/vazirmatn.woff2', 'audio/satz.mp3', 'ziele/satz-richtig.json', 'ziele/satz-i.json',
  'paket/index.mjs', 'paket/pronunciada-module.mjs', 'paket/liste.json'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(HUELLE).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('huelle-') && k !== HUELLE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    let treffer;                                    // zuerst die Hülle, dann Audio und Ziellaute (legt trainer.js ab)
    for (const n of [HUELLE, ...(await caches.keys()).filter((k) => k.startsWith('trainer-'))]) treffer ||= await (await caches.open(n)).match(e.request, { ignoreSearch: true });
    if (!treffer) return fetch(e.request);
    const bereich = /^bytes=(\d+)-(\d*)$/.exec(e.request.headers.get('range') || '');
    if (!bereich) return treffer;
    const b = await treffer.arrayBuffer();          // Audio wird oft in Bereichen angefragt
    const von = +bereich[1], bis = bereich[2] ? Math.min(+bereich[2], b.byteLength - 1) : b.byteLength - 1;
    if (von > bis) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${b.byteLength}` } });
    return new Response(b.slice(von, bis + 1), { status: 206, headers: { 'Content-Type': treffer.headers.get('content-type') || '', 'Content-Range': `bytes ${von}-${bis}/${b.byteLength}`, 'Content-Length': String(bis - von + 1), 'Accept-Ranges': 'bytes' } });
  })());
});
