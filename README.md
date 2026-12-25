# Aussprachetrainer Deutsch für Dari-Sprecher

Hören, nachsprechen, höchstens ein Hinweis. Läuft im Handybrowser, nach dem ersten Laden (rund 80 MB) ohne Internet. Aufnahmen verlassen das Gerät nicht, kein Konto, kein Tracking.

## Aufbau einer Übung (`index.html`, `trainer.js`)

Sieben Laute: ü, ö, ch, z, kurzes u, kurzes i, Anfänge wie st und br ohne eingeschobenen Vokal. Je Laut 8 Sätze und 3 bis 4 Hörpaare. Eine Übung: Wortpaare unterscheiden, Hinweis zur Mundstellung, 5 Sätze (schwache zuerst), dazu bis zu 2 Sätze früherer Laute. „Heute“ wählt erst neue Laute, danach den schwächsten. Taxi-Audio: jeder Satz zweimal mit 4 s Pause.

## Auswertung

Jede Aufnahme wird gegen den richtigen Satz und gegen eine Fassung mit dem typischen falschen Laut geprüft. Verglichen werden die Logits der Wortwerte. Je Laut zwei Grenzen (`GRENZEN` in `werkzeuge/inhalt_bauen.py`): darunter ein Hinweis, darüber „gut“, dazwischen „noch einmal“ ohne Tadel. Satzwert unter 0,1 gilt als anderer Satz. Das gerollte R gilt als richtig.

Gemessen am 25.12.2026 an echten deutschen Sprechern (FLEURS, CC BY 4.0). Vorläufige Grenzen (2 % Fehlalarm) an einer Hälfte der Sätze gewählt, an der anderen geprüft. Die eingebauten Grenzen sind danach von Hand gerundet und meist vorsichtiger:

| Laut | Fehlalarm je Wort | erkannt |
|---|---|---|
| ü statt i | 0 % | 97 % |
| ö statt e | 0 % | 100 % |
| ch statt sch | 1,9 % | 100 % |
| z statt s | 1,3 % | 83 % |
| u statt o | 0 % | 98 % |
| i statt e | 2,4 % | 99 % |
| Einschub | 3,3 % | nicht messbar |

„Erkannt“ heißt: Wörter mit dem anderen Laut, geprüft gegen den Ziellaut. Mit den eingebauten Grenzen und zwei künstlichen Stimmen: 112 von 112 richtigen Fassungen „gut“, von 112 absichtlich falschen 93 Hinweis, 10 unsicher, 9 übersehen. **Mit Dari-Sprechern nicht geprüft.** pf wurde wegen Fehlalarmen weggelassen.

# Handytest (`test.html`)

Prüft auf dem Handy des Lernenden: Dari-Text, Audio, Aufnahme, Nutzung ohne Netz, Ausspracheprüfung. Oberfläche auf Dari, Ergebnis als kurzer deutscher Text zum Teilen. Es wird nichts automatisch gesendet.

## Ablauf

Startseite mit einem Knopf. Danach läuft alles allein: Satz abspielen und gleichzeitig über das Mikrofon aufnehmen, Paket laden (setzt nach Abbruch fort), Aussprache an der Musterstimme und an der Aufnahme prüfen, Offline-Speicher zählen, Gerätedaten lesen. Zum Schluss „Senden“ über das Teilen-Menü. Die früheren Einzeltests liegen unter `#einzeln`. Texte der Startseite in gesprochenem Dari.

## Starten

```bash
python3 -m http.server 8123 --bind 127.0.0.1 --directory .
```

Dann http://localhost:8123 öffnen. Auf dem Handy braucht die Seite HTTPS (Mikrofon, Offline-Speicher).

## Aufbau

- `trainer/` Inhalt, Audio, Ziellaute und Taxi-Audio, erzeugt mit `werkzeuge/inhalt_bauen.py` aus `werkzeuge/inhalt.py`
- `app.js` Handytest und Bericht, `pruefer.js` Ausspracheprüfung im Hintergrund, `sw.js` Offline-Speicher
- `paket/` Pronunciada 1.5.0, 77 MB in Stücken bis 6 MB, erzeugt mit `werkzeuge/paket_teilen.py`
- `netz.txt` prüft, ob es Internet gibt, und darf nicht in den Offline-Speicher
- `ziele/` Ziellaute, erzeugt mit `pronunciada.core.phones_for(satz, 'de')` derselben Version
- Nach jeder Änderung `HUELLE` in `sw.js` hochzählen, sonst zeigt das Handy die alte Fassung.

## Ausspracheregel im Handytest

Jede Aufnahme wird gegen den richtigen Satz und gegen „finf Bicher fir“ geprüft. Ein Wort fällt auf, wenn der Wert für ü mehr als 0,05 unter dem für i liegt. Ein Hinweis erscheint erst bei zwei von drei Wörtern.

Gemessen am 25.12.2026 mit echten deutschen Sprechern (FLEURS, CC BY 4.0, Entwicklungsteil). Die Grenze wurde an einem Teil gewählt und an anderen Aufnahmen geprüft: 5 % Fehlalarm bei 73 ü-Wörtern, 90 % erkannt bei 150 Wörtern mit i, die gegen ü geprüft wurden. Für zwei von drei Wörtern gerechnet etwa 1 % und 97 %. Das sind Muttersprachler, keine Lernenden. Mit Dari-Sprechern nicht geprüft.

## Test in einem nachgestellten Galaxy A17 (25.12.2026)

Android-15-Emulator, 1080 x 2340, Chrome 124. Rechenleistung so gebremst, dass ein Kern etwa 10 % langsamer ist als für das Helio G99 errechnet (Geekbench 6 einzeln 729; Mac-Wert etwa 2700 angenommen). Ton eingespielt.

- 4 und 3 GB RAM: Ausspracheprüfung ohne Absturz, größter Seitenprozess etwa 490 MB. Mit der genauen Bremse bei 3 GB nach dem Stopp 10 s beim ersten Mal, danach 4 s.
- Flugmodus und Chrome ganz geschlossen: Seite startet, Prüfung läuft.

- Trainer (ohne Bremse, 4 GB RAM): Übung mit richtiger und falscher Aufnahme, Neustart im Flugmodus, Taxi-Audio bei dunklem Bildschirm.

Nicht nachstellbar: Samsungs eigene Oberfläche und Speicherverwaltung, Mikrofon, Hitze, Mobilfunk.

## Lizenzen

Pronunciada: Apache 2.0, Modell ZIPA CC BY 4.0 (lingjzhu), weitere in `lizenzen/`. Schrift Vazirmatn: OFL 1.1. Stimme im Audio: Thorsten-Voice (CC0), erzeugt mit Piper.
