// Testseite (Stufe 0). Alles bleibt auf dem Gerät, nichts wird automatisch gesendet.
const SATZ = 'Ich möchte fünf Bücher für die Schule.';
const FALSCH = 'Ich möchte finf Bicher fir die Schule.';
const WORTE_UE = [2, 3, 4];                 // fünf, Bücher, für
const ABSTAND = -0.05;                      // Wert für ü muss so weit unter dem für i liegen (Messung: README)
const MINDESTENS = 2;                       // erst ein Hinweis, wenn das bei zwei der drei Wörter so ist
const $ = (s) => document.querySelector(s);
const inhalt = $('#inhalt');
const de = (t) => `<span lang="de" dir="ltr">${t}</span>`;
const satz = (t) => `<span class="satz" lang="de" dir="ltr">${t}</span>`;

// ---------- Speicher (IndexedDB) ----------
const db = new Promise((ok, nein) => {
  const r = indexedDB.open('testseite', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('werte');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => nein(r.error);
});
const lesen = async (k) => {
  const d = await db;
  return new Promise((ok, nein) => { const r = d.transaction('werte').objectStore('werte').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
};
const schreiben = async (k, v) => {
  const d = await db;
  return new Promise((ok, nein) => { const t = d.transaction('werte', 'readwrite'); t.objectStore('werte').put(v, k); t.oncomplete = ok; t.onerror = () => nein(t.error); });
};
let stand = {};
const merken = async (test, werte) => { stand[test] = { ...stand[test], ...werte }; await schreiben('stand', stand); };

// ---------- Aufräumen beim Wechsel ----------
let aufraeumen = [];
const beimVerlassen = (f) => aufraeumen.push(f);

// ---------- Aufnahme ----------
async function aufnehmen(knopf, fertig, meldung) {
  const seite = aktuell;
  let strom;
  knopf.disabled = true;                    // kein zweiter Start, während nach dem Mikrofon gefragt wird
  try {
    strom = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (f) {
    if (seite !== aktuell) return;
    knopf.disabled = false;
    meldung('اجازهٔ مایکروفون داده نشد. لطفاً در تنظیمات مرورگر اجازه بدهید.', String(f.name || f));
    return;
  }
  knopf.disabled = false;
  if (seite !== aktuell) { strom.getTracks().forEach((t) => t.stop()); return; }
  const rek = new MediaRecorder(strom);
  const teile = [];
  const alt = knopf.textContent;
  let verworfen = false;
  const stopp = () => { if (rek.state !== 'inactive') rek.stop(); };
  const uhr = setTimeout(stopp, 10000);
  beimVerlassen(() => { verworfen = true; stopp(); });
  rek.ondataavailable = (e) => { if (e.data.size) teile.push(e.data); };
  rek.onstop = () => {
    clearTimeout(uhr);
    strom.getTracks().forEach((t) => t.stop());
    if (verworfen) return;
    knopf.textContent = alt;
    knopf.onclick = () => aufnehmen(knopf, fertig, meldung);
    fertig(new Blob(teile, { type: rek.mimeType }));
  };
  rek.start();
  knopf.textContent = 'تمام شد، بس کنید';
  knopf.onclick = stopp;
}
async function ton16k(blob) {
  const ctx = new AudioContext();
  const roh = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(roh.duration * 16000)), 16000);
  const q = off.createBufferSource();
  q.buffer = roh; q.connect(off.destination); q.start();
  return (await off.startRendering()).getChannelData(0).slice();
}

// ---------- Tests ----------
const jaNein = (test, frage) => `<h2>${frage}</h2><div class="reihe"><button data-antwort="ja" class="haupt">بلی</button><button data-antwort="nein">نخیر</button></div>`;
function antworten(test) {
  inhalt.querySelectorAll('[data-antwort]').forEach((b) => { b.onclick = async () => { await merken(test, { ok: b.dataset.antwort === 'ja' }); location.hash = ''; }; });
}

const TESTS = {
  text: { name: 'خواندن متن', zeigen() {
    inhalt.innerHTML = `<p>این متن را بخوانید:</p>
      <div class="kasten">کلمهٔ ${de('das Buch')} یعنی «کتاب». جمع آن ${de('die Bücher')} است. در حالت ${de('Dativ')} می‌گوییم: ${de('mit den Büchern')}.</div>
      ${satz(SATZ)}<p>من برای مکتب پنج کتاب می‌خواهم.</p>${jaNein('text', 'آیا همه چیز درست و خوانا است؟')}`;
    antworten('text');
  } },
  ton: { name: 'شنیدن صدا', zeigen() {
    inhalt.innerHTML = `<p>جمله را بشنوید. بعد با صدای بلند تکرار کنید.</p>${satz(SATZ)}<button id="spiel" class="haupt">شنیدن</button><div id="frage" hidden>${jaNein('ton', 'آیا صدا را خوب شنیدید؟')}</div>`;
    const a = new Audio('audio/satz.mp3');
    beimVerlassen(() => a.pause());
    $('#spiel').onclick = () => { a.currentTime = 0; a.play().catch((f) => merken('ton', { fehler: String(f) })); $('#frage').hidden = false; $('#spiel').classList.remove('haupt'); };
    antworten('ton');
  } },
  aufnahme: { name: 'ضبط صدای شما', zeigen() {
    inhalt.innerHTML = `<p>جمله را بخوانید و صدای خود را ضبط کنید. صدای شما فقط در مبایل شما می‌ماند.</p>${satz(SATZ)}
      <button id="rek" class="haupt">شروع ضبط</button><p id="meldung" role="status"></p>
      <div id="danach" hidden><button id="vergleich">شنیدن هر دو: اول اصلی، بعد صدای شما</button>${jaNein('aufnahme', 'آیا صدای خود را شنیدید؟')}</div>`;
    const original = new Audio('audio/satz.mp3'), eigen = new Audio();
    beimVerlassen(() => { original.pause(); eigen.pause(); if (eigen.src) URL.revokeObjectURL(eigen.src); });
    const meldung = (t, f) => { $('#meldung').textContent = t; if (f) merken('aufnahme', { ok: false, fehler: f }); };
    $('#rek').onclick = () => aufnehmen($('#rek'), (blob) => {
      if (eigen.src) URL.revokeObjectURL(eigen.src);
      eigen.src = URL.createObjectURL(blob);
      merken('aufnahme', { fehler: undefined, format: blob.type });
      $('#meldung').textContent = 'ضبط شد.';
      $('#danach').hidden = false;
    }, meldung);
    $('#vergleich').onclick = () => { eigen.pause(); original.currentTime = 0; original.onended = () => { eigen.currentTime = 0; eigen.play().catch(() => {}); }; original.play().catch(() => {}); };
    antworten('aufnahme');
  } },
  offline: { name: 'کار بدون انترنت', zeigen() {
    const fertig = !!navigator.serviceWorker?.controller;
    inhalt.innerHTML = `<div class="kasten ${fertig ? '' : 'warn'}">${fertig ? 'صفحه در مبایل شما ذخیره شده است.' : 'صفحه هنوز ذخیره نشده است. کمی صبر کنید و صفحه را دوباره باز کنید.'}</div>
      <ol><li>دکمهٔ پایین را بزنید.</li><li>حالت پرواز را روشن کنید.</li><li>این صفحه را کاملاً ببندید و دوباره باز کنید.</li></ol>
      <button id="los" class="haupt" ${fertig ? '' : 'disabled'}>آماده هستم</button><p id="meldung" role="status"></p>
      <p class="klein">اگر صفحه باز شود، این آزمایش خودش ثبت می‌شود. اگر باز نشود، انترنت را روشن کنید و «باز نشد» را بزنید.</p>
      <button id="nicht">باز نشد</button>`;
    $('#los').onclick = async () => {
      const fest = navigator.storage?.persist ? await navigator.storage.persist() : false;
      await merken('offline', { wartet: true, dauerhaft: fest });
      $('#meldung').textContent = 'خوب. حالا حالت پرواز را روشن کنید و صفحه را ببندید.';
    };
    $('#nicht').onclick = async () => { await merken('offline', { ok: false, wartet: false }); location.hash = ''; };
  } },
  video: { name: 'ویدیو از مبایل', zeigen() {
    inhalt.innerHTML = `<p>یک ویدیوی بزرگ ${de('Nicos Weg')} را از مبایل خود انتخاب کنید. ویدیو به انترنت فرستاده نمی‌شود.</p>
      <label class="datei haupt" id="wahl">انتخاب ویدیو<input type="file" accept="video/*,.webm,.mkv" id="datei"></label>
      <p id="meldung" role="status"></p><div id="spieler" hidden><video playsinline controls></video>
      <button id="sprung" class="haupt">رفتن به دقیقهٔ ${de('12:00')}</button>
      <div class="reihe"><button id="nochmal">دوباره</button><button id="zurueck10">۱۰ ثانیه عقب</button><button id="langsam">آهسته</button></div>
      ${jaNein('video', 'آیا ویدیو روان و درست پخش شد؟')}</div>`;
    const v = $('video');
    let start = 0, ende = Infinity, klick = 0;
    beimVerlassen(() => { v.pause(); if (v.src) URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); });
    $('#datei').onchange = (e) => {
      const d = e.target.files[0];
      if (!d) return;
      if (v.src) URL.revokeObjectURL(v.src);
      const t0 = performance.now();
      ende = Infinity;
      v.src = URL.createObjectURL(d);
      $('#spieler').hidden = false;
      $('#wahl').classList.remove('haupt');
      $('#meldung').textContent = 'ویدیو باز می‌شود …';
      v.onloadeddata = () => { $('#meldung').textContent = ''; merken('video', { fehler: undefined, mb: Math.round(d.size / 1e6), typ: d.type, startMs: Math.round(performance.now() - t0), dauerMin: Number.isFinite(v.duration) ? Math.round(v.duration / 60) : 'unbekannt' }); };
      v.onerror = () => { if (!v.getAttribute('src')) return; $('#meldung').textContent = 'این ویدیو باز نشد.'; merken('video', { ok: false, mb: Math.round(d.size / 1e6), fehler: `Code ${v.error?.code} ${v.error?.message || ''}`.trim() }); };
    };
    $('#sprung').onclick = () => { start = Number.isFinite(v.duration) && v.duration < 740 ? v.duration / 2 : 720; ende = start + 20; klick = performance.now(); v.currentTime = start; v.play().catch(() => {}); };
    v.onseeked = () => { if (klick) { merken('video', { sprungMs: Math.round(performance.now() - klick), sprungZiel: Math.round(start), sprungIst: Math.round(v.currentTime) }); klick = 0; } };
    v.ontimeupdate = () => {
      if (v.currentTime < ende) return;
      v.pause(); ende = Infinity;
      const q = v.getVideoPlaybackQuality?.();
      if (q) merken('video', { bilder: q.totalVideoFrames, verloren: q.droppedVideoFrames });
    };
    $('#nochmal').onclick = () => { ende = start + 20; v.currentTime = start; v.play().catch(() => {}); };
    $('#zurueck10').onclick = () => { v.currentTime = Math.max(0, v.currentTime - 10); };
    $('#langsam').onclick = (e) => { v.playbackRate = v.playbackRate === 1 ? 0.75 : 1; e.target.textContent = v.playbackRate === 1 ? 'آهسته' : 'عادی'; };
    antworten('video');
  } },
  aussprache: { name: 'بررسی تلفظ', async zeigen() {
    inhalt.innerHTML = '<p>لطفاً صبر کنید …</p>';
    const seite = aktuell;
    const liste = await (await fetch('paket/liste.json')).json();
    const fehlt = await fehlendeTeile(liste);
    if (seite !== aktuell) return;
    if (fehlt.length) ladeSeite(liste); else pruefSeite(liste);
  } },
};

// ---------- Aussprachepaket ----------
const teilUrl = (t) => new URL('paket/' + t.datei, location.href.split('#')[0]).href;
const alleTeile = (liste) => liste.dateien.flatMap((d) => d.teile);
async function fehlendeTeile(liste) {
  const cache = await caches.open('paket-' + liste.version);
  const da = new Set((await cache.keys()).map((r) => r.url));
  return alleTeile(liste).filter((t) => !da.has(teilUrl(t)));
}
async function ladeSeite(liste) {
  const seite = aktuell;
  const gesamt = alleTeile(liste).reduce((s, t) => s + t.bytes, 0);
  const mb = (n) => Math.round(n / 1e6);
  inhalt.innerHTML = `<p>برای بررسی تلفظ یک بستهٔ بزرگ لازم است: ${de(mb(gesamt) + ' MB')}. فقط یک بار. بهتر است با وای‌فای دانلود کنید.</p>
    <progress max="${gesamt}" value="0"></progress><p id="meldung" role="status"></p><button id="laden" class="haupt">دانلود بسته</button>
    <p class="klein">اگر انترنت قطع شود، دانلود از همان‌جا ادامه پیدا می‌کند.</p>`;
  const cache = await caches.open('paket-' + liste.version);
  const zeig = async (plus = 0) => {
    const f = await fehlendeTeile(liste);
    if (seite !== aktuell || !$('progress')) return;
    const n = gesamt - f.reduce((s, t) => s + t.bytes, 0) + plus;
    $('progress').value = n;
    $('#meldung').innerHTML = de(`${mb(n)} / ${mb(gesamt)} MB`);
  };
  await zeig();
  const abbruch = new AbortController();
  beimVerlassen(() => abbruch.abort());
  if (seite !== aktuell) return;
  $('#laden').onclick = async () => {
    const knopf = $('#laden');
    knopf.disabled = true;
    const t0 = performance.now();
    try {
      for (const t of await fehlendeTeile(liste)) {
        const r = await fetch(teilUrl(t), { signal: abbruch.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = await r.blob();
        if (b.size !== t.bytes) throw new Error('unvollständig');
        await cache.put(teilUrl(t), new Response(b));
        await zeig();
      }
      await merken('aussprache', { downloadSek: Math.round((performance.now() - t0) / 1000), fehler: undefined });
      if (seite === aktuell) pruefSeite(liste);
    } catch (f) {
      if (f.name === 'AbortError') return;
      await merken('aussprache', { fehler: 'Download: ' + (f.message || f) });
      if (seite !== aktuell) return;
      knopf.disabled = false;
      knopf.textContent = 'ادامهٔ دانلود';
      $('#meldung').textContent = 'دانلود قطع شد. دوباره دکمه را بزنید.';
    }
  };
}
function pruefSeite(liste) {
  let arbeiter = null, versuch = 'richtig', beschaeftigt = false;
  beimVerlassen(() => arbeiter?.terminate());
  inhalt.innerHTML = `<p id="aufgabe"></p><div id="satz"></div><button id="rek" class="haupt">شروع ضبط</button><div id="meldung" role="status"></div><div id="weiter"></div>`;
  const aufgabe = () => {
    $('#aufgabe').innerHTML = versuch === 'richtig' ? '۱ از ۲: این جمله را عادی و درست بخوانید.' : '۲ از ۲: حالا <b>قصداً غلط</b> بخوانید، با «ای» به جای ' + de('ü') + '. فقط برای آزمایش برنامه.';
    $('#satz').innerHTML = satz(versuch === 'richtig' ? SATZ : FALSCH);
    $('#meldung').innerHTML = ''; $('#weiter').innerHTML = '';
    $('#rek').classList.add('haupt');
  };
  aufgabe();
  const fehler = (t, f) => { $('#meldung').textContent = t; merken('aussprache', { ok: false, fehler: f }); };
  $('#rek').onclick = () => aufnehmen($('#rek'), async (blob) => {
    if (beschaeftigt) return;
    beschaeftigt = true; $('#rek').disabled = true;
    $('#meldung').innerHTML = '<p>برنامه گوش می‌کند. بار اول کمی طول می‌کشد …</p>';
    const ende = () => { beschaeftigt = false; if ($('#rek')) $('#rek').disabled = false; };
    try {
      const ton = await ton16k(blob);
      let spitze = 0;
      for (const x of ton) spitze = Math.max(spitze, Math.abs(x));
      if (spitze < 0.02 || ton.length < 16000) { $('#meldung').textContent = 'صدا خیلی آهسته یا کوتاه بود. دوباره ضبط کنید.'; ende(); return; }
      const ziele = await Promise.all(['richtig', 'i'].map((n) => fetch(`ziele/satz-${n}.json`).then((r) => r.json())));
      if (!arbeiter) arbeiter = new Worker('pruefer.js', { type: 'module' });
      arbeiter.onerror = (e) => { fehler('بررسی کار نکرد.', 'Prüfer: ' + (e.message || 'Absturz')); arbeiter = null; ende(); };
      arbeiter.onmessage = async ({ data }) => {
        ende();
        if (data.fehler) {
          arbeiter.terminate(); arbeiter = null;
          fehler('بررسی کار نکرد.', data.fehler);
          if (/beschädigt|fehlt/.test(data.fehler)) ladeSeite(liste);     // nur die kaputten Teile neu holen
          return;
        }
        const [ue, i] = data.ergebnisse;
        const werte = WORTE_UE.map((n) => ({ wort: ue.worte[n].text, ue: +ue.worte[n].wert.toFixed(2), i: +i.worte[n].wert.toFixed(2) }));
        const treffer = werte.filter((w) => w.ue - w.i < ABSTAND);
        const auffaellig = treffer.length >= MINDESTENS ? treffer[0] : null;
        await merken('aussprache', { ok: true, fehler: undefined, [versuch]: { werte, auffaellig: treffer.map((w) => w.wort), hinweis: !!auffaellig, ladenMs: data.ladenMs, pruefenMs: data.pruefenMs, sek: +(ton.length / 16000).toFixed(1) } });
        $('#meldung').innerHTML = auffaellig
          ? `<div class="kasten warn">یک بار دیگر به صدای ${de('ü')} در کلمهٔ ${de(auffaellig.wort)} گوش کنید. زبان مثل «ای»، لب‌ها گرد.</div>`
          : `<div class="kasten">صدای ${de('ü')} خوب شنیده شد.</div>`;
        $('#rek').classList.remove('haupt');
        const w = document.createElement('button');
        w.className = 'haupt';
        w.textContent = versuch === 'richtig' ? 'بعدی' : 'تمام';
        w.onclick = () => { if (versuch === 'richtig') { versuch = 'falsch'; aufgabe(); } else location.hash = ''; };
        $('#weiter').replaceChildren(w);
      };
      arbeiter.postMessage({ liste, ton, ziele });
    } catch (f) { ende(); if ($('#meldung')) fehler('بررسی کار نکرد.', String(f.message || f)); }
  }, fehler);
}

// ---------- Übersicht und Bericht ----------
const zeichen = (k) => (stand[k]?.ok === true ? '<span class="ok">شد ✓</span>' : stand[k]?.ok === false ? '<span class="nein">نشد</span>' : '<span class="stand">باقی</span>');
function uebersicht() {
  const naechster = Object.keys(TESTS).find((k) => stand[k]?.ok === undefined);
  const imMessenger = /; wv\)/.test(navigator.userAgent);
  inhalt.innerHTML = `${imMessenger ? '<div class="kasten warn">لطفاً این صفحه را در ' + de('Chrome') + ' باز کنید، نه در داخل ' + de('Telegram') + '.</div>' : ''}<p>سلام! این صفحه نشان می‌دهد که برنامهٔ آلمانی در مبایل شما چطور کار می‌کند. شش آزمایش کوتاه است.</p>
    <button id="los" class="haupt">${naechster ? (Object.keys(stand).length ? 'ادامه' : 'شروع') : 'فرستادن نتیجه'}</button>
    <ul class="liste">${Object.entries(TESTS).map(([k, t]) => `<li><button data-test="${k}"><span>${t.name}</span>${zeichen(k)}</button></li>`).join('')}</ul>
    ${naechster ? '<button id="bericht">دیدن نتیجه</button>' : ''}`;
  $('#los').onclick = () => { location.hash = naechster || 'bericht'; };
  if ($('#bericht')) $('#bericht').onclick = () => { location.hash = 'bericht'; };
  inhalt.querySelectorAll('[data-test]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.test; }; });
}
function berichtText() {
  const wort = (k) => (stand[k]?.ok === true ? 'ja' : stand[k]?.ok === false ? 'NEIN' : 'offen');
  const v = stand.video || {}, a = stand.aussprache || {}, o = stand.offline || {};
  const android = /Android [\d.]+/.exec(navigator.userAgent)?.[0] || 'kein Android';
  const browser = /(SamsungBrowser|Edg|Chrome|Firefox|Version)\/[\d]+/.exec(navigator.userAgent)?.[0] || '';
  const probe = (n) => { const p = a[n]; return p ? `${n}: ${p.werte.map((w) => `${w.wort} ${w.ue}/${w.i}`).join(', ')}; eher i gehört bei: ${p.auffaellig.join(', ') || 'nichts'}, Hinweis: ${p.hinweis ? 'ja' : 'nein'}; Laden ${p.ladenMs} ms, Prüfen ${p.pruefenMs} ms für ${p.sek} s` : `${n}: offen`; };
  const zeilen = ['Testseite Stufe 0', `Gerät: ${android}, ${browser}, RAM ${navigator.deviceMemory || '?'} GB, Breite ${innerWidth}`, `VPN beim Test: ${stand.vpn?.an === undefined ? 'nicht angegeben' : stand.vpn.an ? 'an' : 'aus'}`,
    `1 Text lesbar: ${wort('text')}`, `2 Audio: ${wort('ton')}`, `3 Aufnahme: ${wort('aufnahme')} ${stand.aufnahme?.format || ''}`,
    `4 Offline: ${wort('offline')}, dauerhaft gespeichert: ${o.dauerhaft === undefined ? '?' : o.dauerhaft ? 'ja' : 'nein'}`,
    `5 Video: ${wort('video')}${v.mb ? `, ${v.mb} MB, Start ${v.startMs ?? '?'} ms, Sprung ${v.sprungMs ?? '?'} ms (Ziel ${v.sprungZiel ?? '?'} s, erreicht ${v.sprungIst ?? '?'} s), verlorene Bilder ${v.verloren ?? '?'} von ${v.bilder ?? '?'}` : ''}`,
    `6 Aussprache läuft: ${wort('aussprache')}${a.downloadSek !== undefined ? `, Download ${a.downloadSek} s` : ''}`, '   ' + probe('richtig'), '   ' + probe('falsch')];
  for (const k of Object.keys(TESTS)) if (stand[k]?.fehler) zeilen.push(`Fehler ${k}: ${stand[k].fehler}`);
  return zeilen.join('\n');
}
function bericht() {
  inhalt.innerHTML = `<h2>آیا VPN روشن است؟</h2><div class="reihe"><button data-vpn="1">روشن</button><button data-vpn="0">خاموش</button></div>
    <p>این نتیجه است. نام و صدای شما در آن نیست.</p><pre lang="de" dir="ltr"></pre><button id="teilen" class="haupt">فرستادن نتیجه</button><button id="kopie">کاپی متن</button><p id="meldung" role="status"></p>`;
  const neu = () => { $('pre').textContent = berichtText(); inhalt.querySelectorAll('[data-vpn]').forEach((b) => b.classList.toggle('haupt', stand.vpn?.an === (b.dataset.vpn === '1'))); };
  neu();
  inhalt.querySelectorAll('[data-vpn]').forEach((b) => { b.onclick = async () => { await merken('vpn', { an: b.dataset.vpn === '1' }); neu(); }; });
  const kopieren = async () => { try { await navigator.clipboard.writeText(berichtText()); $('#meldung').textContent = 'کاپی شد.'; } catch { $('#meldung').textContent = 'لطفاً متن را با انگشت انتخاب و کاپی کنید.'; } };
  $('#kopie').onclick = kopieren;
  $('#teilen').onclick = () => (navigator.share ? navigator.share({ text: berichtText() }).catch((f) => { if (f.name !== 'AbortError') kopieren(); }) : kopieren());
}

// ---------- Start ----------
// netz.txt liegt absichtlich nicht im Offline-Speicher: Antwort heißt, es gibt Internet.
const netzDa = () => (navigator.onLine ? fetch('netz.txt', { cache: 'no-store', signal: AbortSignal.timeout?.(4000) }).then((x) => x.ok, () => false) : Promise.resolve(false));
let aktuell = null;
function zeigen() {
  aufraeumen.forEach((f) => f());
  aufraeumen = [];
  aktuell = {};
  const k = location.hash.slice(1);
  $('#zurueck').hidden = !k;
  $('#titel').textContent = TESTS[k]?.name || (k === 'bericht' ? 'نتیجه' : 'آزمایش مبایل');
  scrollTo(0, 0);
  if (TESTS[k]) TESTS[k].zeigen(); else if (k === 'bericht') bericht(); else uebersicht();
}
$('#zurueck').onclick = () => { location.hash = ''; };
addEventListener('hashchange', zeigen);
stand = (await lesen('stand')) || {};
if (stand.offline?.wartet && navigator.serviceWorker?.controller && !(await netzDa())) await merken('offline', { ok: true, wartet: false });
navigator.serviceWorker?.addEventListener('controllerchange', () => { if (location.hash === '#offline') zeigen(); });
navigator.serviceWorker?.register('sw.js').catch((f) => merken('offline', { fehler: String(f) }));
zeigen();
