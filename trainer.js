// Aussprachetrainer: hören, sprechen, höchstens ein Hinweis. Alles bleibt auf dem Gerät.
const $ = (s) => document.querySelector(s);
const inhalt = $('#inhalt');
const de = (t) => `<span lang="de" dir="ltr">${t}</span>`;
const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
const mische = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const VERSUCHE = 3;
const { laute: LAUTE } = await (await fetch('trainer/inhalt.json')).json();
const LAUT = Object.fromEntries(LAUTE.map((l) => [l.id, l]));
const messenger = /; wv\)/.test(navigator.userAgent);

// ---------- Fortschritt ----------
let stand = { laute: {}, saetze: {} };
try { stand = { ...stand, ...JSON.parse(localStorage.getItem('trainer') || '{}') }; } catch { /* von vorn */ }
const sichern = () => { try { localStorage.setItem('trainer', JSON.stringify(stand)); } catch { /* läuft auch ohne */ } };
const mittel = (k) => { const v = stand.laute[k]?.v; return v?.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
function merke(k, datei, wert) {
  const l = stand.laute[k] ||= { v: [] };
  l.v = [...l.v, wert].slice(-10); l.t = Date.now();
  stand.saetze[datei] = wert; sichern();
}
// Neue Laute der Reihe nach, danach der schwächste. Lange nicht geübte rücken vor.
function naechsterLaut() {
  const neu = LAUTE.find((l) => mittel(l.id) === null);
  if (neu) return neu.id;
  const rang = (l) => mittel(l.id) - Math.min(0.5, (Date.now() - stand.laute[l.id].t) / 864e5 * 0.07);
  return [...LAUTE].sort((a, b) => rang(a) - rang(b))[0].id;
}

// ---------- Seitenwechsel ----------
let aktuell = {}, aufraeumen = [];
const beimVerlassen = (f) => aufraeumen.push(f);
function neueSeite(titel, zurueck = true) {
  aufraeumen.forEach((f) => f()); aufraeumen = []; aktuell = {};
  $('#titel').textContent = titel; $('#zurueck').hidden = !zurueck; scrollTo(0, 0);
  return aktuell;
}

// ---------- Abspielen ----------
let spieler = null;
function spiele(quelle, tempo = 1) {
  spieler?.pause();
  const a = spieler = new Audio(quelle);
  a.playbackRate = tempo; a.preservesPitch = true;
  return new Promise((ok) => { a.onended = a.onerror = a.onpause = ok; a.play().catch(ok); });
}

// ---------- Paket und Audio laden ----------
const paketListe = async () => (await fetch('paket/liste.json')).json();
const teile = (l) => l.dateien.flatMap((d) => d.teile);
const url = (d) => new URL(d, location.href).href;
const tonDateien = () => LAUTE.flatMap((l) => [...l.saetze.flatMap((s) => [`trainer/audio/${s.datei}.mp3`, `trainer/ziele/${s.datei}.json`]), ...l.paare.flatMap((_, n) => ['a', 'b'].map((x) => `trainer/audio/${l.id}-p${n}${x}.mp3`)), `trainer/taxi/${l.id}.mp3`]);
const laden = { fertig: false, laeuft: null, da: 0, gesamt: 1, fehler: false, zeig: () => {} };
async function ladeAlles() {
  const liste = laden.liste ||= await paketListe();
  const gross = await caches.open('paket-' + liste.version), klein = await caches.open('trainer-1');
  const habeK = new Set((await klein.keys()).map((r) => r.url)), habeG = new Set((await gross.keys()).map((r) => r.url));
  const offen = [...tonDateien().map((d) => ({ u: url(d), bytes: 15000, c: klein, habe: habeK })), ...teile(liste).map((t) => ({ u: url('paket/' + t.datei), bytes: t.bytes, soll: t.bytes, c: gross, habe: habeG }))];
  laden.gesamt = offen.reduce((s, t) => s + t.bytes, 0);
  laden.da = offen.filter((t) => t.habe.has(t.u)).reduce((s, t) => s + t.bytes, 0);
  laden.zeig();
  for (const t of offen.filter((x) => !x.habe.has(x.u))) {
    for (let v = 1; ; v += 1) {
      try {
        const r = await fetch(t.u, { signal: AbortSignal.timeout?.(240000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = await r.blob();
        if (t.soll && b.size !== t.soll) throw new Error('unvollständig');
        await t.c.put(t.u, new Response(b, { headers: { 'Content-Type': r.headers.get('content-type') || '' } }));
        break;
      } catch (f) { if (v >= 4 || f.name === 'QuotaExceededError') throw f; await warte(1500 * v); }
    }
    laden.da += t.bytes; laden.zeig();
  }
  laden.fertig = true; navigator.storage?.persist?.().catch(() => {});
}
function starteLaden() {
  if (laden.fertig || laden.laeuft) return laden.laeuft;
  laden.fehler = false;
  laden.laeuft = ladeAlles().catch(() => { laden.fehler = true; }).finally(() => { laden.laeuft = null; laden.zeig(); });
  return laden.laeuft;
}
function ladeKasten(wo) {
  wo.innerHTML = '<div class="kasten"><p id="lt"></p><progress></progress><button id="ln" hidden>ادامهٔ دانلود</button></div>';
  $('#ln').onclick = starteLaden;
  laden.zeig = () => {
    if (!wo.isConnected) return;
    wo.hidden = laden.fertig;
    const mb = (n) => Math.round(n / 1e6);
    $('#lt').innerHTML = laden.fehler ? 'انترنت قطع شد. باز دکمه ره بزن، از همو جای پیش میره.' : `برنامه دانلود میشه، فقط یک دفعه: ${de(`${mb(laden.da)} / ${mb(laden.gesamt)} MB`)}`;
    wo.querySelector('progress').max = laden.gesamt; wo.querySelector('progress').value = laden.da;
    $('#ln').hidden = !laden.fehler;
  };
  laden.zeig();
}

// ---------- Aufnahme: stoppt von selbst nach dem Sprechen ----------
async function nimmAuf(knopf) {
  const strom = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = new AudioContext(), mess = ctx.createAnalyser(), feld = new Float32Array(1024);
  let takt;
  try {
    ctx.createMediaStreamSource(strom).connect(mess); mess.fftSize = 1024;
    const rek = new MediaRecorder(strom), stuecke = [];
    rek.ondataavailable = (e) => { if (e.data.size) stuecke.push(e.data); };
    const zu = new Promise((ok) => { rek.onstop = ok; });
    const stopp = () => { if (rek.state !== 'inactive') rek.stop(); };
    beimVerlassen(stopp);
    rek.start();
    knopf.disabled = false; knopf.classList.add('rot'); knopf.textContent = 'حالی بگو … (خلاص شد؟ بزن)'; knopf.onclick = stopp;
    const start = performance.now(); let ruhe = 1, laut = 0, zuletzt = 0;
    takt = setInterval(() => {
      mess.getFloatTimeDomainData(feld);
      const pegel = Math.sqrt(feld.reduce((s, x) => s + x * x, 0) / feld.length), jetzt = performance.now();
      if (jetzt - start > 150) ruhe = Math.min(ruhe, Math.max(pegel, 0.001));
      if (pegel > Math.max(0.012, ruhe * 4)) { laut += 1; zuletzt = jetzt; }
      if ((laut >= 5 && jetzt - zuletzt > 1300) || jetzt - start > 10000) stopp();
    }, 80);
    await zu;
    return new Blob(stuecke, { type: rek.mimeType });
  } finally { clearInterval(takt); strom.getTracks().forEach((t) => t.stop()); ctx.close(); }
}
async function ton16k(blob) {
  const ctx = new AudioContext(), roh = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(roh.duration * 16000)), 16000), q = off.createBufferSource();
  q.buffer = roh; q.connect(off.destination); q.start();
  return (await off.startRendering()).getChannelData(0).slice();
}

// ---------- Prüfen ----------
let arbeiter = null, ruheUhr;
function pruefe(ton, ziele) {
  clearTimeout(ruheUhr);
  arbeiter ||= new Worker('pruefer.js', { type: 'module' });
  const w = arbeiter, weg = () => { w.terminate(); if (arbeiter === w) arbeiter = null; };
  return new Promise((ok, nein) => {
    const uhr = setTimeout(() => { weg(); nein(new Error('Zeit')); }, 120000);
    w.onerror = () => { clearTimeout(uhr); weg(); nein(new Error('Absturz')); };
    w.onmessage = ({ data }) => { clearTimeout(uhr); ruheUhr = setTimeout(weg, 300000); if (data.fehler) { weg(); nein(new Error(data.fehler)); } else ok(data.ergebnisse); };
    w.postMessage({ liste: laden.liste, ton, ziele });
  });
}
// Je geprüftem Wort: Passt der richtige Laut besser oder der typische falsche? Abstand der Logits, Grenzen je Laut gemessen.
// Zwischen den Grenzen heißt „nicht sicher“: kein Tadel, sondern noch einmal.
const logit = (p) => { const q = Math.min(0.9999, Math.max(0.0001, p)); return Math.log(q / (1 - q)); };
export function urteil([gut, falsch], worte, [rotUnter, gutUeber]) {
  if (gut.gesamt < 0.1) return { art: 'anders' };   // vermutlich ein anderer Satz oder nur Lärm
  const w = worte.map((i) => ({ i, d: logit(gut.worte[i].wert) - logit(falsch.worte[i].wert) }));
  const rot = w.filter((x) => x.d < rotUnter).sort((x, y) => x.d - y.d);
  if (rot.length) return { art: 'rot', wort: rot[0].i, w };
  return { art: w.filter((x) => x.d > gutUeber).length * 2 >= w.length ? 'gut' : 'unklar', w };
}

// ---------- Startseite ----------
function start() {
  neueSeite('تلفظ آلمانی', false);
  const chrome = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
  if (messenger) { inhalt.innerHTML = `<div class="kasten warn">اول ای صفحه ره ده ${de('Chrome')} واز کو.</div><a class="datei haupt" href="${chrome}">ده ${de('Chrome')} واز کو</a>`; return; }
  const zeichen = (k) => { const m = mittel(k); return m === null ? '<span class="stand">نو</span>' : m >= 0.8 ? '<span class="ok">خوب ✓</span>' : '<span class="nein">تمرین کو</span>'; };
  inhalt.innerHTML = `<div id="lade"></div>
    <button id="heute" class="haupt gross">تمرین امروز</button>
    <p class="klein">هر روز ده دقیقه. بشنو، بگو، و برنامه میگه کدام صدا درست نیس.</p>
    <h2>صداها</h2><ul class="liste">${LAUTE.map((l) => `<li><button data-l="${l.id}"><b>${de(l.zeichen)}</b>${zeichen(l.id)}</button></li>`).join('')}</ul>
    <button id="taxi">شنیدن ده موتر</button>
    <p class="klein">صدایت ده مبایل خودت می‌مانه. <a href="test.html">چیزی کار نمی‌کنه؟</a></p>`;
  ladeKasten($('#lade'));
  $('#heute').onclick = () => ueben(naechsterLaut());
  $('#taxi').onclick = taxi;
  inhalt.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => ueben(b.dataset.l); });
}

// ---------- Übung: hören, Mund, sprechen ----------
async function ueben(k) {
  starteLaden();
  const l = LAUT[k], seite = neueSeite('تمرین');
  let richtig = 0;
  const fragen = mische(l.paare.map((p, n) => ({ p, n, x: Math.random() < 0.5 ? 'a' : 'b' })));
  for (const [nr, f] of fragen.entries()) { if (await hoeren(l, f, nr, fragen.length)) richtig += 1; if (seite !== aktuell) return; }
  await mund(l, richtig, fragen.length); if (seite !== aktuell) return;
  const wert = (s) => stand.saetze[s.datei] ?? 0.5;
  const eigene = mische(l.saetze).sort((a, b) => wert(a) - wert(b)).slice(0, 5).map((s) => [l, s]);
  const alte = mische(LAUTE.filter((x) => x.id !== k && mittel(x.id) !== null)).slice(0, 2).map((x) => [x, mische(x.saetze).sort((a, b) => wert(a) - wert(b))[0]]);
  const folge = [...eigene, ...alte], erg = [];
  for (const [nr, [x, s]] of folge.entries()) { erg.push(await sprechen(x, s, nr, folge.length)); if (seite !== aktuell) return; }
  neueSeite('خلاص شد');
  const gut = erg.filter((x) => x === 1).length;
  inhalt.innerHTML = `<div class="kasten"><h2>آفرین!</h2><p>از ${de(folge.length)} جمله ${de(gut)} ده دفعهٔ اول خوب بود.</p></div><button id="mehr" class="haupt">یک صدای دگه</button><button id="heim">بس اس برای امروز</button>`;
  $('#mehr').onclick = () => ueben(naechsterLaut()); $('#heim').onclick = start;
}
const fort = (n, von) => `<progress max="${von}" value="${n}"></progress>`;
function hoeren(l, { p, n, x }, nr, von) {
  const datei = (y) => `trainer/audio/${l.id}-p${n}${y}.mp3`, reihe = mische(['a', 'b']);
  return new Promise((fertig) => {
    inhalt.innerHTML = `${fort(nr, von)}<h2>کدام کلمه ره می‌شنوی؟</h2><button id="spiel" class="haupt">شنیدن</button>
      <div class="reihe">${reihe.map((y) => `<button data-x="${y}">${de(p[y === 'a' ? 0 : 1])}</button>`).join('')}</div><div id="antwort" role="status"></div>`;
    const vor = () => spiele(datei(x));
    $('#spiel').onclick = vor; vor();
    inhalt.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => {
      const ok = b.dataset.x === x;
      inhalt.querySelectorAll('[data-x]').forEach((c) => { c.classList.toggle('haupt', c.dataset.x === x); c.onclick = () => spiele(datei(c.dataset.x)); });
      $('#antwort').innerHTML = `<div class="kasten ${ok ? '' : 'warn'}">${ok ? 'درست ✓' : 'نی. هر دو کلمه ره بزن و فرقش ره بشنو.'}</div><button id="weiter" class="haupt">بعدی</button>`;
      $('#weiter').onclick = () => { spieler?.pause(); fertig(ok); };
    }; });
  });
}
function mund(l, richtig, von) {
  return new Promise((fertig) => {
    inhalt.innerHTML = `<p>از ${de(von)} کلمه ${de(richtig)} ره درست شنیدی.</p><div class="laut">${de(l.zeichen)}</div><div class="kasten"><b>دهان:</b> ${l.tipp}</div>
      <p class="klein">نه مثل ${de(l.statt)}.</p><button id="spiel">نمونه ره بشنو: ${de(l.paare[0][0])}</button><button id="weiter" class="haupt">حالی خودم میگم</button>`;
    $('#spiel').onclick = () => spiele(`trainer/audio/${l.id}-p0a.mp3`);
    $('#weiter').onclick = () => { spieler?.pause(); fertig(); };
  });
}
function sprechen(l, s, nr, von) {
  const seite = aktuell, worte = s.de.split(' '), quelle = `trainer/audio/${s.datei}.mp3`;
  let versuch = 0, eigen = null;
  const zeile = (rot = -1) => worte.map((w, i) => (i === rot ? `<mark>${w}</mark>` : s.worte.includes(i) ? `<u>${w}</u>` : w)).join(' ');
  return new Promise((fertig) => {
    inhalt.innerHTML = `${fort(nr, von)}<p class="klein">صدای ${de(l.zeichen)}</p><div class="satz" lang="de" dir="ltr" id="satz">${zeile()}</div><p>${s.dari}</p>
      <div class="reihe"><button id="spiel">شنیدن</button><button id="langsam">آهسته</button></div>
      <button id="rek" class="haupt gross">بگو</button><div id="antwort" role="status"></div><button id="weiter" hidden></button>`;
    const weiter = (t, wert, haupt) => { const b = $('#weiter'); b.hidden = false; b.textContent = t; b.classList.toggle('haupt', haupt); b.onclick = () => { spieler?.pause(); fertig(wert); }; };
    const sag = (html, art = '') => { $('#antwort').innerHTML = `<div class="kasten ${art}">${html}</div>${eigen ? `<div class="reihe"><button id="vorbild">آلمانی</button><button id="selbst">صدای خودم</button></div>` : ''}`; if (eigen) { $('#vorbild').onclick = () => spiele(quelle); $('#selbst').onclick = () => spiele(eigen); } };
    beimVerlassen(() => { if (eigen) URL.revokeObjectURL(eigen); });
    $('#spiel').onclick = () => spiele(quelle); $('#langsam').onclick = () => spiele(quelle, 0.7);
    spiele(quelle);
    const bereit = (t) => { const b = $('#rek'); b.disabled = false; b.classList.remove('rot'); b.textContent = t; b.onclick = los; };
    async function los() {
      spieler?.pause(); $('#rek').disabled = true; $('#weiter').hidden = true; $('#satz').innerHTML = zeile();
      let blob;
      try { blob = await nimmAuf($('#rek')); } catch {
        if (seite !== aktuell) return;
        sag('مایکروفون اجازه نداره. ده تنظیمات ' + de('Chrome') + ' اجازه بتی.', 'warn'); bereit('بگو'); weiter('بعدی', null, false); return;
      }
      if (seite !== aktuell) return;
      if (eigen) URL.revokeObjectURL(eigen);
      eigen = URL.createObjectURL(blob);
      $('#rek').disabled = true; $('#rek').classList.remove('rot'); $('#rek').textContent = 'صبر کو …';
      let u;
      try {
        if (!laden.fertig) {                       // Paket noch nicht da: selbst vergleichen statt warten
          sag('برنامه هنوز دانلود میشه. صدای خودته کتی آلمانی مقایسه کو.'); bereit('یک دفعهٔ دگه'); weiter('بعدی', null, true); return;
        }
        const ton = await ton16k(blob);
        if (ton.length < 9600 || ton.reduce((m, x) => Math.max(m, Math.abs(x)), 0) < 0.02) u = { art: 'leise' };
        else u = urteil(await pruefe(ton, await (await fetch(`trainer/ziele/${s.datei}.json`)).json()), s.worte, l.grenzen);
      } catch (f) {
        if (seite !== aktuell) return;
        if (/beschädigt|fehlt/.test(f.message)) { laden.fertig = false; starteLaden(); }
        sag('ای دفعه نشد. یک دفعهٔ دگه بگو.', 'warn'); bereit('یک دفعهٔ دگه'); weiter('بعدی', null, false); return;
      }
      if (seite !== aktuell) return;
      if (u.art !== 'gut' && u.art !== 'rot') {
        sag({ leise: 'صدایت آهسته بود. نزدیک‌تر بگو.', unklar: 'درست نشنیدم. آرام و واضح بگو.', anders: 'ای جمله ره نشنیدم. تمام جمله ره بگو.' }[u.art]); bereit('یک دفعهٔ دگه'); weiter('بعدی', null, false); return;
      }
      versuch += 1;
      if (u.art === 'gut') {
        const wert = versuch === 1 ? 1 : 0.6; merke(l.id, s.datei, wert);
        sag(`<b>خوب شد ✓</b> صدای ${de(l.zeichen)} درست شنیده شد.`); bereit('یک دفعهٔ دگه'); weiter('بعدی', wert, true); return;
      }
      $('#satz').innerHTML = zeile(u.wort);
      sag(`<b>${de(worte[u.wort].replace(/[.,?!]/g, ''))}</b><br>${l.falsch}`, 'warn');
      bereit('یک دفعهٔ دگه');
      if (versuch >= VERSUCHE) { merke(l.id, s.datei, 0); $('#rek').classList.remove('haupt'); weiter('باکی نداره، بعدی', 0, true); } else { $('#rek').classList.add('haupt'); weiter('بعدی', 0, false); const b = $('#weiter'), alt = b.onclick; b.onclick = () => { merke(l.id, s.datei, 0); alt(); }; }
    }
    bereit('بگو');
  });
}

// ---------- Taxi: läuft auch bei dunklem Bildschirm ----------
function taxi() {
  starteLaden();
  neueSeite('شنیدن ده موتر');
  inhalt.innerHTML = `<div class="kasten">پیش از حرکت روشن کو. جمله ره بشنو و ده وقت خاموشی بلند بگو. ده وقت رانندگی مبایل ره نگیر.</div>
    <button id="lauf" class="haupt gross">شروع</button><p id="was" role="status"></p><audio id="ta" preload="none"></audio>`;
  const a = $('#ta'); let n = Math.max(0, LAUTE.findIndex((l) => l.id === naechsterLaut()));
  const setz = () => {
    a.src = `trainer/taxi/${LAUTE[n].id}.mp3`; $('#was').innerHTML = `صدای ${de(LAUTE[n].zeichen)}`;
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: `Aussprache: ${LAUTE[n].zeichen}`, artwork: [{ src: 'icon-192.png', sizes: '192x192' }] });
  };
  const wechsel = (d) => { n = (n + d + LAUTE.length) % LAUTE.length; setz(); a.play().catch(() => {}); };
  setz();
  a.onended = () => wechsel(1);
  a.onplay = () => { $('#lauf').textContent = 'ایستاد کو'; }; a.onpause = () => { if ($('#lauf')) $('#lauf').textContent = 'شروع'; };
  a.onerror = () => { $('#was').textContent = 'صدا واز نشد. انترنت ره بیبین.'; };
  $('#lauf').onclick = () => (a.paused ? a.play().catch(() => {}) : a.pause());
  try { navigator.mediaSession.setActionHandler('nexttrack', () => wechsel(1)); navigator.mediaSession.setActionHandler('previoustrack', () => wechsel(-1)); } catch { /* nicht überall */ }
  beimVerlassen(() => a.pause());
}

// ---------- Start ----------
$('#zurueck').onclick = () => { spieler?.pause(); start(); };
navigator.serviceWorker?.register('sw.js').catch(() => {});
start();
if (!messenger) {                                  // schon alles da? Sonst lädt es, sobald er übt.
  try {
    laden.liste = await paketListe();
    const da = async (n) => new Set((await (await caches.open(n)).keys()).map((r) => r.url));
    const g = await da('paket-' + laden.liste.version), k = await da('trainer-1');
    laden.fertig = teile(laden.liste).every((t) => g.has(url('paket/' + t.datei))) && tonDateien().every((d) => k.has(url(d)));
  } catch { /* zeigt den Ladekasten */ }
  if (!laden.fertig) { $('#lade').innerHTML = `<div class="kasten">دفعهٔ اول ${de('80 MB')} انترنت کار داره. وای‌فای خوبتر اس.<button id="hol" class="haupt">دانلود کو</button></div>`; $('#hol').onclick = () => { ladeKasten($('#lade')); starteLaden(); }; } else laden.zeig();
}
