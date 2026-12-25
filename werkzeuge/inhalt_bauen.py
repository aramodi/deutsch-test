"""Baut Audio, Ziellaute und trainer/inhalt.json. Aufruf: python inhalt_bauen.py <thorsten.onnx> <Zielordner>
Braucht piper-tts, pronunciada 1.5.0 und ffmpeg.
Jeder Ton wird viermal erzeugt, behalten wird die Fassung, die der Prüfer am klarsten vom falschen Laut trennt."""
import copy, json, math, os, shutil, subprocess, sys, tempfile, wave
from piper import PiperVoice
from piper.config import SynthesisConfig
from pronunciada.core import phones_for
from inhalt import LAUTE
FALSCH = {'ue': {'ʏ': ['ɪ'], 'yː': ['iː', 'i']}, 'oe': {'œ': ['ɛ'], 'øː': ['eː', 'e']}, 'ch': {'ç': ['ʃ']}, 'z': {'ts': ['s', 'z']}, 'u': {'ʊ': ['ɔ']}, 'i': {'ɪ': ['ɛ']}}
for _k in ('ue', 'oe', 'u', 'i'): FALSCH[_k].update({a + 'ɐ': [f[0] + 'ɐ'] for a, f in list(FALSCH[_k].items())})   # „Tür“: ü und r sind ein Laut
VOKALE = 'aeiouɑɛɪɔʊœøyʏəɐ'
# Je Laut: unter dem ersten Wert Hinweis, über dem zweiten sicher gut, dazwischen „nicht sicher“ (Messung: README)
GRENZEN = {'ue': [-1.5, 0.5], 'oe': [-0.3, 1], 'ch': [-0.3, 1.5], 'z': [-2.5, -1], 'u': [-0.3, 1], 'i': [-0.3, 1], 'st': [0, 1.5]}
laute = lambda w: [p for s in w['syllables'] for p in s['phones']]
def zweite_fassung(ziel, k):
    """Ziellaute mit dem typischen falschen Laut, dazu die Nummern der geprüften Wörter."""
    e, nr = copy.deepcopy(ziel), []
    for i, w in enumerate(e['words']):
        ps = laute(w)
        if k == 'st':
            if len(ps) < 3 or ps[0]['ipa'][0] in VOKALE or ps[1]['ipa'][0] in VOKALE: continue
            vor = ps[0]['ipa'] == 'ʃ'
            neu = {**copy.deepcopy(ps[0]), 'ipa': 'ɛ' if vor else 'e', 'alts': [['ə', -.69], ['ɪ', -.69]], 'nucleus': False}
            w['syllables'][0]['phones'].insert(0 if vor else 1, neu)
        else:
            g = [p for p in (ps[:1] if k == 'z' else ps) if p['ipa'] in FALSCH[k]]
            if len(g) != 1: continue
            f = FALSCH[k][g[0]['ipa']]
            g[0]['ipa'], g[0]['alts'] = f[0], [[a, -.69] for a in f[1:]]
        nr.append(i)
    return e, nr
def ziele(satz, k):
    z = phones_for(satz, 'de')
    for w in z['words']: w['alternatives'] = []
    return (z, *zweite_fassung(z, k))
logit = lambda p: math.log(min(.9999, max(1e-4, p)) / (1 - min(.9999, max(1e-4, p))))
def main(modell, wurzel):
    from pronunciada import Scorer
    from pronunciada.core import reference_from_target
    v, pruefer = PiperVoice.load(modell, modell + '.json'), Scorer('de')
    def beste(text, datei, tempo, note):
        with tempfile.TemporaryDirectory() as t:
            noten = []
            for i in range(4): sprich(text, f'{t}/{i}.mp3', tempo); subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{t}/{i}.mp3', '-ar', '16000', f'{t}/{i}.wav'], check=True); noten.append(note(f'{t}/{i}.wav'))
            shutil.copy(f'{t}/{noten.index(max(noten))}.mp3', datei)
        return round(max(noten), 1)
    def satznote(f, gut, schlecht, nr):
        a, b = (pruefer.score(f, reference_from_target(copy.deepcopy(z))) for z in (gut, schlecht))
        return min(logit(a.words[i].prob) - logit(b.words[i].prob) for i in nr) + logit(a.prob) / 10
    def paarnote(f, eigen, fremd): return logit(pruefer.score(f, eigen).prob) - logit(pruefer.score(f, fremd).prob)
    def sprich(text, datei, tempo=1.15):
        with tempfile.NamedTemporaryFile(suffix='.wav') as t:
            with wave.open(t.name, 'wb') as w: v.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=tempo))
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', t.name, '-af', 'loudnorm=I=-17:TP=-2,apad=pad_dur=0.15', '-ar', '22050', '-ac', '1', *(['-b:a', '40k'] if datei.endswith('.mp3') else []), datei], check=True)
    for d in ('audio', 'taxi', 'ziele'): os.makedirs(f'{wurzel}/{d}', exist_ok=True)
    aus = []
    for l in LAUTE:
        k, saetze, noten = l['id'], [], []
        for n, (de, dari) in enumerate(l['saetze']):
            gut, schlecht, nr = ziele(de, k); name = f'{k}-{n}'
            if len(nr) < 2: raise SystemExit(f'zu wenig geprüfte Wörter: {de}')
            json.dump([gut, schlecht], open(f'{wurzel}/ziele/{name}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
            noten.append(beste(de, f'{wurzel}/audio/{name}.mp3', 1.15, lambda f: satznote(f, gut, schlecht, nr)))
            saetze.append({'de': de, 'dari': dari, 'datei': name, 'worte': nr})
        paare = []
        for n, (a, b) in enumerate(l['paare']):
            for x, w, y in (('a', a, b), ('b', b, a)): noten.append((w, beste(w + '.', f'{wurzel}/audio/{k}-p{n}{x}.mp3', 1.3, lambda f: paarnote(f, w, y))))
            paare.append([a, b])
        # Taxi: jeder Satz zweimal, danach jeweils eine Pause zum Nachsprechen
        with tempfile.TemporaryDirectory() as t:
            liste = ''
            for n in range(len(saetze)):
                q = os.path.abspath(f'{wurzel}/audio/{k}-{n}.mp3')
                subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', q, '-af', 'apad=pad_dur=4', '-ar', '22050', f'{t}/{n}.wav'], check=True)
                liste += f"file '{t}/{n}.wav'\n" * 2
            open(f'{t}/l.txt', 'w').write(liste)
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{t}/l.txt', '-ac', '1', '-b:a', '32k', f'{wurzel}/taxi/{k}.mp3'], check=True)
        aus.append({'grenzen': GRENZEN[k], **{x: l[x] for x in ('id', 'zeichen', 'statt', 'tipp', 'falsch')}, 'saetze': saetze, 'paare': paare})
        print(k, noten, flush=True)
    json.dump({'laute': aus}, open(f'{wurzel}/inhalt.json', 'w'), ensure_ascii=False, separators=(',', ':'))
if __name__ == '__main__': main(*sys.argv[1:])
