# 🎬 SeaCut – Offline-Video-Editor fürs Handy

SeaCut ist ein Video-Editor im Stil von CapCut, der **komplett ohne Internet** funktioniert.
Gemacht für TikTok-Storytelling mit Voiceover – zum Beispiel wochenlang auf einem Kreuzfahrtschiff.

- 📱 **Handy zuerst** (iPhone, Safari): Hochformat, Daumenbedienung, große Knöpfe. Aufs iPad passt dasselbe Layout, nur breiter mit Seitenleiste.
- ✈️ Läuft im **Flugmodus**. Netzwerk nur im Download-Center und für Updates.
- 🎞️ Export als **MP4 (H.264 + AAC)** in **1080p oder 720p**, **30 oder 60 fps** – direkt in die Fotos-App.
- 🔒 Kein Konto, kein Abo, keine Werbung, keine Tracker.

**👉 App-Link:** https://mailo1709.github.io/Flipper-/seacut/

---

## Inhalt

1. [Auf dem Handy installieren](#1-auf-dem-handy-installieren)
2. [Was kann SeaCut?](#2-was-kann-seacut)
3. [Bedienung](#3-bedienung)
4. [Mediathek füllen (zu Hause im WLAN)](#4-mediathek-füllen-zu-hause-im-wlan)
5. [Speicher, Backup & Wiederherstellung](#5-speicher-backup--wiederherstellung)
6. [Offline-Test-Checkliste](#6-offline-test-checkliste)
7. [Updates](#7-updates)
8. [Probleme lösen & Grenzen](#8-probleme-lösen--grenzen)
9. [Für Entwickler](#9-für-entwickler)

---

## 1. Auf dem Handy installieren

1. Den Link **https://mailo1709.github.io/Flipper-/seacut/** in **Safari** öffnen (nicht Chrome – nur Safari kann Web-Apps installieren).
2. Unten auf **Teilen** (Quadrat mit Pfeil) → **„Zum Home-Bildschirm“** → **„Hinzufügen“**.
3. SeaCut **vom Home-Bildschirm** öffnen. Warten, bis auf der Startseite **„✈️ offline bereit“** steht (einmalig ca. 60 MB).
4. Auf **„⚠️ nicht dauerhaft“** tippen, falls angezeigt – dann darf iOS die Daten nicht automatisch löschen.

> ⚠️ **Immer über das Icon auf dem Home-Bildschirm öffnen.** Safari-Tab und Home-Bildschirm-App haben getrennte Speicher.

Die App wird bei jedem Push auf den Haupt-Branch automatisch neu auf GitHub Pages veröffentlicht (siehe [Abschnitt 9](#9-für-entwickler)).

---

## 2. Was kann SeaCut?

| Bereich | Funktionen |
| --- | --- |
| **Projekte** | anlegen, aus **Storytelling-Vorlage** starten (Mystery, Horror, Kreuzfahrt-Vlog, Top-5-Fakten, Vorher/Nachher), umbenennen, duplizieren, **Autosave** |
| **Timeline** | 6 Spuren (Text, Overlay, Video/Bild, Voiceover, Musik, Sounds) · Abspielkopf fest in der Mitte, **Wischen = Spulen** · Tippen = auswählen · **weiße Griffe** = kürzen · **lange drücken** = Clip anheben & verschieben (auch in andere Spur) bzw. Menü · **zwei Finger** = Zoom · Einrasten an Abspielkopf/Clipkanten mit Vibration |
| **Clips** | Teilen, Kopieren, Löschen, Länge, Lautstärke, Ein-/Ausblenden, Tempo 0,5×–2×, **5 Tempokurven** (Bullet-Time …), **Rückwärts** |
| **Bewegung** | **Keyframes** für Position, Größe, Drehung, Deckkraft · **Bild-in-Bild** · in der Vorschau mit dem Finger verschieben · Ken Burns · Wackeln |
| **Look** | **32 Übergänge**, **32 Effekte** (VHS, Glitch, Regen, Schnee, Nachtsicht …), **23 Farbfilter**, **Masken** (Kreis, Rechteck, Herz, Stern …), **Green Screen / Chroma Key** |
| **Text** | **21 Text-Vorlagen**, 10 Schriften, Kontur, Schatten, Box, 7 Animationen |
| **Untertitel** | **Automatisch aus dem Voiceover – offline** (Whisper), TikTok-Stil mit **Wort-für-Wort-Highlight**, danach editierbar |
| **Audio** | Voiceover mit **Pegelanzeige** · automatisch **säubern** (Rauschen weg) & **Lautheit angleichen** · Stimm-Effekte **tief, hoch, Radio, Hall, Monster** · **Musik-Ducking** · **Ton aus Videos** trennen/extrahieren · **Ausschnitte als eigene Sounds/Songs** speichern |
| **Mediathek** | Videos, Musik (Stimmung + **BPM**), Sounds, Bilder, Sticker, Overlays, eigene Medien · Suche nach Titel/Tags · Favoriten · Vorhören · bleibt auch mit **30.000+ Einträgen** schnell |
| **Download-Center** | Lädt CC0-/Pixabay-Medien direkt aufs Handy (Ziel ~100 GB), Warteschlange, Pause/Fortsetzen, macht nach App-Neustart weiter |
| **Export** | 1080p/720p, 30/60 fps, H.264 + AAC · „Teilen → Video sichern“ |

---

## 3. Bedienung

**Aufbau (Hochformat):** oben die **Vorschau** (antippen = Play/Pause), darunter die **Timeline**, ganz unten die **Werkzeugleiste**.

- **Unten ohne Auswahl:** Reiter *Bearbeiten · Audio · Text · Effekte · Übergänge · Mediathek*. Ein Reiter öffnet ein Fenster von unten (nach unten wischen oder ✓ schließt es).
- **Clip angetippt:** Die Leiste zeigt Werkzeuge für genau diesen Clip (Teilen, Länge, Lautstärke, Tempo, Filter, Effekte, Keyframes, Maske, Übergang, Audio, Stimme, Löschen …). **‹ Zurück** hebt die Auswahl auf.
- **Lange drücken auf einen Clip:** Ziehen verschiebt ihn. Loslassen ohne zu ziehen öffnet ein Menü.
- **Medien hinzufügen:** Mediathek → antippen. Bilder/Videos landen hinter dem Clip unter dem Abspielkopf, du kannst also einfach der Reihe nach antippen.
- **Text/Clip verschieben:** auswählen und in der Vorschau mit dem Finger ziehen.
- **Keyframes:** Clip → *Keyframes* → „◆ Keyframe hier setzen“. Abspielkopf weiterbewegen und Position/Größe ändern – ab dann entsteht automatisch ein neuer Keyframe.
- **Green Screen:** Green-Screen-Video auf die Overlay-Spur ziehen (lange drücken) → *Chroma* → „Grün“.
- **Auto-Untertitel:** *Text* → „🗣 Auto-Untertitel aus Voiceover“ → Sprache wählen → *Erstellen*.
- **Vorlage im Projekt:** *Bearbeiten* → *Vorlage*.

**Tastatur (iPad/Magic Keyboard):** Leertaste Play · ⌘Z/⇧⌘Z · S Teilen · ⌫ Löschen · ⌘D Kopie · ←/→ Bild · ⇧←/→ Sekunde · +/− Zoom · R Aufnahme · ⌘E Export.

---

## 4. Mediathek füllen (zu Hause im WLAN)

### Variante A – Download-Center in der App (direkt aufs Handy)

1. Startseite → **⬇️ Download-Center**.
2. **API-Schlüssel** eintragen (kostenlos):
   - **Pixabay** (Bilder & Videos): Konto anlegen → https://pixabay.com/api/docs/ → Schlüssel steht im Abschnitt „key“.
   - **Freesound** (Musik & Sounds): Konto anlegen → https://freesound.org/apiv2/apply → „Client secret/Api key“.
   - Openverse braucht keinen Schlüssel.
3. **Pakete auswählen.** Die App zeigt vorher die Gesamtgröße und deinen freien Speicher.
4. **Untertitel-Modell** (45 MB) im selben Fenster laden.
5. **Starten.** Handy ans Ladegerät, App offen lassen. *Pause* jederzeit; wird die App geschlossen, fragt sie beim nächsten Öffnen „Downloads fortsetzen?“.

Standard-Pakete (zusammen ca. 100 GB):

| Bereich | Menge | ca. Größe |
| --- | --- | --- |
| Stock-Videos/B-Roll: Natur, Meer, Stadt, Weltraum, Horror, Hintergründe, Green Screen | 3.600 Clips (1080p) | ~84 GB |
| Musik in 6 Stimmungen (spannend, traurig, episch, chill, horror, lustig) | 1.500 Titel | ~7 GB |
| Sounds: Whoosh, Hit, Impact, Riser, Ambience, Horror, Comedy, UI, Natur | 10.000 | ~2,5 GB |
| Bilder, Texturen, Sticker, Overlays | 20.000 | ~8,5 GB |

Geladen wird **nur CC0** (Freesound, Openverse) bzw. **Pixabay Content License**. Lizenz, Quelle und Urheber werden pro Datei gespeichert.

> **Ehrliche Hinweise:**
> - **Platz:** iOS gibt einer Web-App nur einen Teil des Gerätespeichers. Für 100 GB braucht es ein iPhone mit **256 GB oder mehr** und ausreichend freiem Platz. Wähle sonst nur einzelne Pakete.
> - **Pixabay** liefert pro Suchbegriff höchstens 500 Treffer, und seine Bedingungen untersagen *systematische Massen-Downloads*. Lade deshalb gezielt, was du brauchst.
> - **Freesound** erlaubt 2.000 Anfragen pro Tag – große Pakete dauern evtl. mehrere Tage.
> - **Musik:** Freesound liefert Vorschau-MP3s (~128 kbit/s). Wirklich gute **CC0-Musik ist rar**. Pixabay-Musik gibt es nicht über die API – über den PC-Downloader (`add-local`) kannst du sie trotzdem einbinden.
> - Manche Openverse-Server erlauben keinen Download im Browser (CORS). Diese Dateien werden übersprungen und als „fehlgeschlagen“ angezeigt.

### Variante B – PC-Downloader (schneller, für große Mengen)

Ein Node-Skript auf dem PC/Mac lädt dieselben Pakete und packt sie als ZIP (je max. 2 GB) mit `library.json`. Die ZIPs kommen per AirDrop, USB-Stick oder Dateien-App aufs Handy. In SeaCut dann: **📦 Mediathek → ZIP-Paket importieren** – die App entpackt streamend direkt in den Speicher, ohne alles in den RAM zu laden. → Anleitung: [`../downloader/README.md`](../downloader/README.md)

Dort gibt es auch `npm run model`. Das erzeugt das Untertitel-Modell als ZIP, das du im Download-Center unter „Aus ZIP“ übernimmst.

---

## 5. Speicher, Backup & Wiederherstellung

- **📦 Mediathek** zeigt die **Belegung pro Kategorie** und alle **Pakete** – einzeln löschbar.
- **💾 Sichern:** Projekte und Mediathek-Daten (Titel, Tags, Lizenzen …) als ZIP in die Dateien-App. **„Sichern + eigene Medien“** packt zusätzlich deine Aufnahmen und Importe mit hinein.
- **♻️ Wiederherstellen:** Sicherung auswählen – Projekte und Einträge kommen zurück.
- **🔍 Dateien prüfen:** findet Einträge, deren Datei fehlt (z. B. wenn iOS Speicher freigegeben hat) und räumt sie auf. Pakete danach einfach erneut importieren/laden.

> Tipp: Vor der Reise einmal sichern. Wenn du SeaCut vom Home-Bildschirm löschst, sind alle Daten weg.

---

## 6. Offline-Test-Checkliste

Zu Hause durchspielen, bevor es losgeht:

1. [ ] SeaCut mit Internet öffnen, warten bis **„✈️ offline bereit“**. Im Download-Center: einige Pakete + **Untertitel-Modell** geladen.
2. [ ] App komplett schließen (in der App-Übersicht nach oben wischen).
3. [ ] **Flugmodus an** – auch WLAN aus.
4. [ ] SeaCut vom Home-Bildschirm öffnen → Startseite erscheint.
5. [ ] **„📝 Aus Vorlage“ → „Mystery-Story“** (oder „＋ Neues Projekt“).
6. [ ] **Mediathek** → Bilder/Videos antippen, bis die Timeline ca. **60 Sekunden** lang ist.
7. [ ] **Audio** → **Musik** (z. B. Stimmung „spannend“) hinzufügen.
8. [ ] **Audio → 🎙️ Voiceover aufnehmen** (~30 s sprechen, Kopfhörer empfohlen).
9. [ ] **3 Übergänge:** einen Clip ab dem 2. antippen → *Übergang* → z. B. Glitch; zwei weitere wiederholen.
10. [ ] **Text → 🗣 Auto-Untertitel** → „Deutsch“ → *Erstellen*. Prüfen, ob das gelbe Wort der Stimme folgt.
11. [ ] ▶ abspielen: Bild, Musik (leiser während du sprichst), Stimme, Untertitel.
12. [ ] **Export** → 1080p, 30 fps → *Export starten*.
13. [ ] **„📲 Teilen / In Fotos sichern“** → „Video sichern“ → in der Fotos-App ansehen (60 s, Bild + Ton).
14. [ ] App schließen und wieder öffnen → Projekt ist noch da.

Klappt alles: ✅ bereit für die Reise.

---

## 7. Updates

Neue Versionen lädt die App im Hintergrund, sobald sie mit Internet geöffnet ist. Dann erscheint **„⬆️ Update verfügbar – Neu laden“**. Deine Projekte und Medien bleiben erhalten. Die aktuelle Version steht unten auf der Startseite.

---

## 8. Probleme lösen & Grenzen

| Problem | Lösung |
| --- | --- |
| „⏳ Offline-Cache …“ bleibt | Einmal mit WLAN öffnen und 1–2 Minuten warten (ffmpeg + Spracherkennung ≈ 60 MB). |
| Mikrofon geht nicht | iOS-Einstellungen → Safari → Mikrofon → Erlauben; beim ersten Mal in der App „Erlauben“. |
| Export langsam | Steht im Export-Fenster „ffmpeg.wasm“, fehlt WebCodecs (iOS < 16.4) → iOS aktualisieren. Videos (nicht Bilder) brauchen beim Export am längsten; 720p ist deutlich schneller. |
| Export bricht ab | App im Vordergrund lassen (sie hält den Bildschirm wach), andere Apps schließen. |
| Untertitel-Knopf grau | Modell im Download-Center laden. |
| Download „fehlgeschlagen (CORS)“ | Dieser Server erlaubt keine Browser-Downloads – nimm den PC-Downloader. |

**Bekannte Grenzen (ehrlich):**
- Getestet wurde automatisiert in Chromium mit iPhone-14- und iPad-Emulation (Touch-Gesten, Offline, Export, Untertitel). **Auf echter iPhone-/iPad-Hardware habe ich nicht getestet** – Leistung und Safari-Eigenheiten bitte mit der Checkliste prüfen.
- Haptik: auf Android per Vibration, auf dem iPhone ab iOS 18 über einen Safari-Trick – nicht überall spürbar.
- Rückwärts-Videos ruckeln in der Vorschau etwas (Bild für Bild gesucht); im Export sind sie flüssig.
- Tempo ändert auch die Tonhöhe. Stimm-Effekte erzeugen eine neue Datei (Rückgängig stellt das Original her).
- Whisper „tiny“ ist klein und schnell, macht aber Fehler bei Namen/Fachwörtern – Untertitel lassen sich antippen und korrigieren.

---

## 9. Für Entwickler

```bash
cd video-editor
npm install                 # .npmrc überspringt unnötige GPU-Binärdateien von onnxruntime-node
npm run dev                 # Entwicklungsserver
npm test                    # Vitest: Timeline-Logik, Download-Warteschlange, Keyframes/Tempo, BPM, DSP, Untertitel
npm run build               # Produktions-Build (inkl. Service Worker)
node tests/e2e.mjs phone    # Playwright, iPhone-14-Emulation, echte Touch-Gesten, Offline, Export 720p60
node tests/e2e.mjs tablet   # dasselbe im Tablet-Layout, Export 1080p30
node tests/downloads-e2e.mjs                       # Download-Center gegen nachgebildete APIs
WHISPER_DIR=… node tests/subtitles-e2e.mjs         # Untertitel offline (braucht lokale Modelldateien)
```

**Deployment (GitHub Pages):** `.github/workflows/pages.yml` baut bei jedem Push auf den Standard-Branch (oder `main`) und veröffentlicht
- `https://<nutzer>.github.io/<repo>/` → NOVA ARCADE
- `https://<nutzer>.github.io/<repo>/seacut/` → SeaCut (Vite `BASE_PATH`, Service Worker gilt nur für diesen Pfad)

Einmalig im Repo: *Settings → Pages → Source: GitHub Actions*. `.github/workflows/tests.yml` prüft jeden PR (Typecheck, Vitest, Build, Downloader-Test). Vercel geht weiterhin (`vercel.json`, Root Directory `video-editor`).

**Technik:** Vite · React · TypeScript (strict) · Tailwind · vite-plugin-pwa · Dexie (IndexedDB) · OPFS (Worker, Sync-Access-Handle, Streaming) · fflate · @tanstack/react-virtual · WebGL2 (Übergänge/Effekte/Masken/Chroma in Shadern) · Web Audio · WebCodecs + mp4-muxer · ffmpeg.wasm (Fallback) · transformers.js (Whisper, ONNX/WASM lokal gebündelt).

```
src/
  timeline/   reine Timeline-Logik (+ Tests)
  downloads/  Warteschlange (+ Tests), API-Quellen, Katalog, Download-Center
  subtitles/  Whisper-Worker, Modell-Cache, Untertitel-Karten (+ Tests)
  library/    Import, Suche, BPM, DSP, Audio-Werkzeuge, Backup
  engine/     WebGL-Renderer, Shader, Keyframes/Tempo, Text, Audio-Mix, Wiedergabe
  export/     WebCodecs-Export, ffmpeg.wasm-Fallback
  components/ editor/ timeline/ panels/ inspector/ library/ …
```
