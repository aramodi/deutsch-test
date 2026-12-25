// Läuft im Hintergrund (Web Worker), damit die Seite bedienbar bleibt. Beenden gibt den Speicher frei.
import { createScorer } from './paket/index.mjs';
let pruefer = null;
async function datei(name, liste) {
  const d = liste.dateien.find((x) => x.name === name);
  const cache = await caches.open('paket-' + liste.version);
  const alles = new Uint8Array(d.bytes);
  let an = 0;
  for (const t of d.teile) {
    const r = await cache.match(new URL('paket/' + t.datei, self.location.href).href);
    if (!r) throw new Error('Teil fehlt: ' + t.datei);
    const b = new Uint8Array(await r.arrayBuffer());
    alles.set(b, an);
    an += b.length;
  }
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', alles))].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (h !== d.sha256) {
    for (const t of d.teile) await cache.delete(new URL('paket/' + t.datei, self.location.href).href);
    throw new Error('Datei beschädigt: ' + name);
  }
  return alles;
}
self.onmessage = async ({ data }) => {
  try {
    const start = performance.now();
    if (!pruefer) {
      const liste = data.liste;
      const wasm = URL.createObjectURL(new Blob([await datei('wasm', liste)], { type: 'application/wasm' }));
      pruefer = await createScorer({ lang: 'de', model: await datei('model', liste), bundle: await datei('de', liste), locateFile: () => wasm });
      URL.revokeObjectURL(wasm);
    }
    const bereit = performance.now();
    const ergebnisse = data.ziele.map((z) => {
      const r = pruefer.score(data.ton, z);
      return { gesamt: r.prob, hinweise: r.warnings, worte: r.words.map((w) => ({ text: w.text, wert: w.prob, fehlt: w.omitted })) };
    });
    self.postMessage({ ergebnisse, ladenMs: Math.round(bereit - start), pruefenMs: Math.round(performance.now() - bereit) });
  } catch (f) {
    self.postMessage({ fehler: String((f && f.message) || f) });
  }
};
