# Testseite (Stufe 0)

Prüft auf dem Handy des Lernenden: Dari-Text, Audio, Aufnahme, Nutzung ohne Netz, Ausspracheprüfung. Oberfläche auf Dari, Ergebnis als kurzer deutscher Text zum Teilen. Es wird nichts automatisch gesendet.

## Ablauf

Startseite mit einem Knopf. Danach läuft alles allein: Satz abspielen und gleichzeitig über das Mikrofon aufnehmen, Paket laden (setzt nach Abbruch fort), Aussprache an der Musterstimme und an der Aufnahme prüfen, Offline-Speicher zählen, Gerätedaten lesen. Zum Schluss „Senden“ über das Teilen-Menü. Die früheren Einzeltests liegen unter `#einzeln`. Texte der Startseite in gesprochenem Dari.

## Starten

```bash
python3 -m http.server 8123 --bind 127.0.0.1 --directory .
```

Dann http://localhost:8123 öffnen. Auf dem Handy braucht die Seite HTTPS (Mikrofon, Offline-Speicher).

## Aufbau

- `app.js` Tests und Bericht, `pruefer.js` Ausspracheprüfung im Hintergrund, `sw.js` Offline-Speicher
- `paket/` Pronunciada 1.5.0, 77 MB in Stücken bis 6 MB, erzeugt mit `werkzeuge/paket_teilen.py`
- `netz.txt` prüft, ob es Internet gibt, und darf nicht in den Offline-Speicher
- `ziele/` Ziellaute, erzeugt mit `pronunciada.core.phones_for(satz, 'de')` derselben Version
- Nach jeder Änderung `HUELLE` in `sw.js` hochzählen, sonst zeigt das Handy die alte Fassung.

## Ausspracheregel (vorläufig)

Jede Aufnahme wird gegen den richtigen Satz und gegen „finf Bicher fir“ geprüft. Ein Wort fällt auf, wenn der Wert für ü mehr als 0,05 unter dem für i liegt. Ein Hinweis erscheint erst bei zwei von drei Wörtern.

Gemessen am 25.12.2026 mit echten deutschen Sprechern (FLEURS, CC BY 4.0, Entwicklungsteil). Die Grenze wurde an einem Teil gewählt und an anderen Aufnahmen geprüft: 5 % Fehlalarm bei 73 ü-Wörtern, 90 % erkannt bei 150 Wörtern mit i, die gegen ü geprüft wurden. Für zwei von drei Wörtern gerechnet etwa 1 % und 97 %. Das sind Muttersprachler, keine Lernenden. Mit Dari-Sprechern nicht geprüft.

## Test in einem nachgestellten Galaxy A17 (25.12.2026)

Android-15-Emulator, 1080 x 2340, Chrome 124. Rechenleistung so gebremst, dass ein Kern etwa 10 % langsamer ist als für das Helio G99 errechnet (Geekbench 6 einzeln 729; Mac-Wert etwa 2700 angenommen). Ton eingespielt.

- 4 und 3 GB RAM: Ausspracheprüfung ohne Absturz, größter Seitenprozess etwa 490 MB. Mit der genauen Bremse bei 3 GB nach dem Stopp 10 s beim ersten Mal, danach 4 s.
- Flugmodus und Chrome ganz geschlossen: Seite startet, Prüfung läuft.

Nicht nachstellbar: Samsungs eigene Oberfläche und Speicherverwaltung, Mikrofon, Hitze, Mobilfunk.

## Lizenzen

Pronunciada: Apache 2.0, Modell ZIPA CC BY 4.0 (lingjzhu), weitere in `lizenzen/`. Schrift Vazirmatn: OFL 1.1. Stimme im Audio: Thorsten-Voice (CC0), erzeugt mit Piper.
