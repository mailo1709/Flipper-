# 📥 easyCut Asset-Downloader

Dieses Skript läuft **vor der Reise auf deinem PC/Mac** (mit Internet). Es lädt Musik, Soundeffekte,
Bilder und Overlays über die **offiziellen APIs** von Pixabay, Freesound und Openverse – und zwar
**nur** Medien mit **CC0-Lizenz** bzw. **Pixabay Content License**. Am Ende bekommst du ZIP-Pakete
(je max. 2 GB), die du in easyCut auf dem iPad importierst.

## Was macht es genau?

- Sucht pro Kategorie mit deinen Suchbegriffen (z. B. „epic orchestral“ für *Musik/episch*)
- Lädt nur erlaubte Lizenzen (Freesound: Filter `license:"Creative Commons 0"`, Openverse: `license=cc0`, Pixabay: Pixabay Content License) – zusätzlich wird jede Antwort nochmal geprüft
- Beachtet die **Rate-Limits** (Pixabay 100/min, Freesound 60/min) und wartet bei „HTTP 429“ automatisch
- **Überspringt Duplikate** (gleiche ID oder gleicher Dateiinhalt)
- **Fortsetzen nach Abbruch:** Strg+C drücken, später einfach neu starten – es geht da weiter, wo es aufgehört hat
- Normalisiert **Audio** auf einheitliche Lautheit und **AAC 160 kbit/s** (einstellbar 128–192, oder MP3)
- Verkleinert **Bilder** auf max. **1920 px** (Sticker als PNG mit Transparenz) und erzeugt Vorschaubilder
- Wandelt **Stock-Videos** in iPhone-kompatibles H.264 1080p mit AAC-Ton (max. 60 s) um
- Erkennt das **Tempo (BPM)** jedes Songs
- Wandelt **Overlay-Videos** in iPad-kompatibles H.264 (ohne Ton, max. 1280 px) um
- Berechnet **Waveforms** vorab (damit die App auch bei 500 Songs flüssig bleibt)
- Packt alles in **ZIP-Pakete ≤ 2 GB** mit `library.json` (Titel, Tags, Stimmung, Dauer, Quelle, Lizenz) und `CREDITS.csv`

## 1. Einrichten (einmalig)

1. **Node.js 20 oder neuer** installieren: https://nodejs.org (LTS-Version)
2. Diesen Ordner `downloader` öffnen und im Terminal / in der Eingabeaufforderung:
   ```bash
   npm install
   ```
   (ffmpeg wird automatisch mitinstalliert – du musst nichts extra einrichten.)
3. Datei **`.env.example`** kopieren und in **`.env`** umbenennen. Dann die Schlüssel eintragen:

| Dienst | Wo bekomme ich den Schlüssel? | Pflicht? |
| --- | --- | --- |
| **Pixabay** | Kostenlos registrieren, dann https://pixabay.com/api/docs/ öffnen – der Key steht im Abschnitt „Parameters → key“ | für Bilder & Overlays |
| **Freesound** | Kostenlos registrieren, dann https://freesound.org/apiv2/apply → „Create new API credential“ → den **„Client secret/Api key“** nehmen | für Musik & Sounds |
| **Openverse** | Optional. Ohne Schlüssel geht es auch, nur langsamer. | nein |

```ini
PIXABAY_API_KEY=12345678-abcdef...
FREESOUND_API_KEY=AbCdEf123...
```

## 2. Mengen & Suchbegriffe anpassen

Alles steht in **`config.json`**. Standard:

| Kategorie | Menge | Unterkategorien | ca. Größe |
| --- | --- | --- | --- |
| Stock-Videos/B-Roll (1080p, mit Ton, max. 60 s) | 3.600 | natur, meer, stadt, weltraum, horror, hintergrund, greenscreen | ~84 GB |
| Musik (mit BPM) | 1.500 | spannend, traurig, episch, chill, horror, lustig | ~7 GB |
| Soundeffekte | 10.000 | whoosh, hit, impact, riser, ambience, horror, comedy, ui, natur | ~2,5 GB |
| Bilder | 18.000 | hintergrund, natur, textur, sticker (PNG mit Transparenz) | ~7,5 GB |
| Overlays | 2.000 | light leak, bokeh, lens flare, film grain … | ~1 GB |

Zusammen ca. **100 GB**. Dieselben Pakete gibt es auch im Download-Center der App (direkt aufs Handy).

Beispiel – mehr Horror-Musik mit eigenen Suchbegriffen:

```json
"horror": { "count": 120, "queries": ["horror music", "creepy music", "dark ambient", "ghost", "haunted"] }
```

Video-Einstellungen unter `videos`: `quality` (`large` = 1080p, `medium` = 720p), `maxSeconds`, `keepAudio`.

Weitere Einstellungen: `audioBitrateKbps` (128–192), `audioFormat` (`m4a` oder `mp3`), `maxImageSize`, `packSizeGB`, `concurrency` (gleichzeitige Downloads).

> **Tipp:** Die API-Sprache ist Englisch – englische Suchbegriffe liefern deutlich mehr Treffer.

## 3. Herunterladen

```bash
npm run download
```

- Fortschritt wird angezeigt, z. B. `✓  42/85 Epic Trailer Theme [Freesound]`
- **Pausieren:** Strg+C. **Fortsetzen:** einfach nochmal `npm run download`.
- Nur bestimmte Kategorien: `npm run download -- --only music/episch,sfx`
- Übersicht: `npm run status`

Zeitbedarf (Richtwert): einige Stunden für alles – am besten über Nacht laufen lassen.
Freesound erlaubt max. 2.000 Anfragen pro Tag; falls das Limit erreicht ist, wartet das Skript bzw. du setzt am nächsten Tag fort.

## 4. Pakete bauen

```bash
npm run pack
```

Ergebnis im Ordner **`output/packs/`**:

```
seacut-musik-1.zip      (≤ 2 GB)
seacut-musik-2.zip
seacut-sounds-1.zip
seacut-bilder-1.zip
seacut-overlays-1.zip
seacut-videos-1.zip … seacut-videos-42.zip
```

**Untertitel-Modell:** `npm run model` lädt Whisper tiny (~45 MB) und legt `seacut-untertitel-modell.zip` in `output/packs/`. In easyCut: Download-Center → Untertitel-Modell → „Aus ZIP“.

**Weitere KI-Modelle** (alle landen als ZIP in `output/packs/`, Import im Download-Center unter „Aus ZIP“):

| Befehl | Was | Größe |
| --- | --- | --- |
| `npm run model -- stimme` | Vorlesestimme „Thorsten“ (männlich, beste Qualität) | ~63 MB |
| `npm run model -- kerstin` / `ramona` / `eva` | weitere deutsche Stimmen (eva = klein) | ~63 / 63 / 21 MB |
| `npm run model -- bildki` | Bild-KI CLIP (erkennt Meer, Schiff, Strand … in eigenen Clips) | ~152 MB |
| `npm run model -- alle` | Untertitel + Thorsten + Bild-KI | ~260 MB |

Außerdem `output/CREDITS.csv` mit Titel, Urheber, Quelle und Lizenz jeder Datei (öffnet sich in Excel/Numbers).
Speicherbedarf mit den Standardmengen: ca. **100 GB** (die Mengen in `config.json` kannst du beliebig verkleinern).

Wie die Pakete aufs iPad kommen, steht in [`../video-editor/README.md`](../video-editor/README.md#5-medien-pakete-aufs-ipad-bringen).

## 5. Pixabay-Musik & eigene Dateien hinzufügen

**Wichtig zu wissen:** Die offizielle Pixabay-API liefert **nur Bilder und Videos** – Musik und Soundeffekte von Pixabay gibt es **nicht über die API**.
Musik & Sounds kommen deshalb automatisch von **Freesound** und **Openverse** (nur CC0).

Wenn du zusätzlich Songs von **pixabay.com/music** willst, lade sie dort im Browser herunter (kostenloser Account),
sortiere sie in Ordner nach Stimmung und übernimm sie so:

```bash
npm run add-local -- --dir "C:\Users\Du\Downloads\pixabay-musik\episch" --category music --sub episch --license "Pixabay Content License" --source Pixabay
npm run add-local -- --dir ~/Downloads/whoosh --category sfx --sub whoosh --license "Pixabay Content License" --source Pixabay
```

Die Dateien werden genauso normalisiert, bekommen Waveforms und landen beim nächsten `npm run pack` in den Paketen.

## 6. Test (für Entwickler)

```bash
npm test
```

Startet einen lokalen **Mock-Server**, der Pixabay, Freesound und Openverse nachbildet, und prüft:
Lizenzfilter, HTTP-429-Behandlung, Duplikat-Erkennung, Fortsetzen ohne doppelte Downloads,
Audio-Normalisierung (AAC 128–192 kbit/s), Bildgröße ≤ 1920 px, Overlay-Video → H.264,
B-Roll-Video 1080p mit Ton, BPM-Erkennung, Paket-Aufteilung, ZIP-Gültigkeit (unzip + streamendes Lesen wie in der App) und `add-local`.
(Benötigt `ffprobe` und `unzip` im System sowie `npm install` im Ordner `video-editor`.)

## Lizenzen kurz erklärt

- **CC0** (Creative Commons Zero): gemeinfrei – du darfst alles damit machen, ohne Namensnennung.
- **Pixabay Content License**: kostenlose Nutzung auch kommerziell, keine Namensnennung nötig. Nicht erlaubt: die Datei unverändert weiterverkaufen/-verteilen.
- Andere Lizenzen (z. B. CC-BY) werden **nicht** geladen.
