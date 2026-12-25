"""Teilt die drei großen Dateien in Stücke von 6 MB, damit ein Abbruch nur ein Stück kostet.
Aufruf: python3 paket_teilen.py <model.onnx> <pronunciada-de.bin> <pronunciada-module.wasm>"""
import hashlib, json, pathlib, sys
ziel = pathlib.Path(__file__).resolve().parent.parent / 'paket'
GROESSE = 6 * 1024 * 1024
liste = []
for name, pfad in zip(('model', 'de', 'wasm'), sys.argv[1:4]):
    b = pathlib.Path(pfad).read_bytes()
    teile = []
    for i in range(0, len(b), GROESSE):
        t = b[i:i + GROESSE]
        datei = f'{name}.{i // GROESSE:02d}.bin'
        (ziel / datei).write_bytes(t)
        teile.append({'datei': datei, 'bytes': len(t)})
    liste.append({'name': name, 'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'teile': teile})
(ziel / 'liste.json').write_text(json.dumps({'version': '1.5.0', 'dateien': liste}, indent=1))
print(sum(d['bytes'] for d in liste), 'Bytes in', sum(len(d['teile']) for d in liste), 'Teilen')
