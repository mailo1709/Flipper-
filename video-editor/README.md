# 🎬 SeaCut – Offline-Video-Editor fürs iPad

SeaCut ist ein Video-Editor im Stil von CapCut, der **komplett ohne Internet** läuft.
Gemacht für TikTok-Storytelling mit Voiceover – zum Beispiel 2–3 Wochen auf einem Kreuzfahrtschiff.

- 📱 Optimiert für **iPad Pro** (Safari, Finger, Apple Pencil, Tastatur)
- ✈️ Läuft im **Flugmodus** – nach der Installation macht die App **keine einzige Netzwerkanfrage**
- 🎞️ Export als **MP4 (H.264 + AAC), 1080 × 1920, 30 fps** – direkt passend für TikTok

---

## Inhalt

1. [Was kann SeaCut?](#1-was-kann-seacut)
2. [Vor der Reise – Checkliste](#2-vor-der-reise--checkliste)
3. [Deployment auf Vercel](#3-deployment-auf-vercel)
4. [Auf dem iPad installieren](#4-auf-dem-ipad-installieren)
5. [Medien-Pakete aufs iPad bringen](#5-medien-pakete-aufs-ipad-bringen)
6. [Offline-Test-Checkliste (Flugmodus)](#6-offline-test-checkliste-flugmodus)
7. [Bedienung](#7-bedienung)
8. [Tastaturkürzel](#8-tastaturkürzel)
9. [Speicher & Datensicherheit](#9-speicher--datensicherheit)
10. [Probleme lösen](#10-probleme-lösen)
11. [Für Entwickler](#11-für-entwickler)

---

## 1. Was kann SeaCut?

| Bereich | Funktionen |
| --- | --- |
| **Projekte** | anlegen, umbenennen, duplizieren, löschen · **Autosave** (speichert < 1 s nach jeder Änderung) |
| **Timeline** | 6 Spuren: Text · Overlay · Video/Bild · Voiceover · Musik · Sounds |
| **Clips** | verschieben (auch zwischen passenden Spuren), zuschneiden (Griffe links/rechts), teilen, duplizieren, löschen, Lautstärke, Ein-/Ausblenden, Geschwindigkeit 0,5×–2× |
| **Voiceover** | direkt in der App aufnehmen, mit **Pegelanzeige**, Übersteuerungs-Warnung, Countdown, Video läuft beim Sprechen mit |
| **Musik-Ducking** | Musik wird automatisch leiser, solange ein Voiceover läuft (Stärke, Absenk- und Rückkehrzeit einstellbar) |
| **Übergänge (18, WebGL)** | Überblendung, Schwarzblende, Weißblitz, Wischen ← → ↑ ↓, Slide ← → ↑ ↓, Zoom rein/raus, Glitch, Unschärfe, Kreis, Pixel, Dreh-Zoom |
| **Bild-Effekte** | Ken Burns (8 Varianten Zoom/Schwenk), Wackeln (Shake), **13 Farbfilter** (Lebendig, Warm, Kühl, Kino, Noir, Vintage, Matt, Horror, Traum, Drama, Abendrot, Nacht …) mit Stärke-Regler |
| **Text** | Titel & Untertitel, 10 Schriften (lokal eingebaut), Farbe, Kontur, Schatten, Box, Position (einfach in der Vorschau ziehen), 7 Ein-/Ausblend-Animationen inkl. Schreibmaschine |
| **Mediathek** | Musik nach Stimmung (spannend, traurig, episch, chill, horror, lustig), Sounds (Whoosh, Hit, Riser, Ambience, UI), Bilder, Overlays, eigene Fotos/Videos · Suche nach Name & Tags · Favoriten · Vorhören |
| **Import** | ZIP-Pakete (bis 2 GB, werden direkt in den App-Speicher entpackt) inkl. `library.json`; einzelne Fotos/Videos/Audios aus der Fotos- oder Dateien-App |
| **Export** | WebCodecs (Hardware-Encoder des iPads) + mp4-muxer · Fallback über **ffmpeg.wasm** (ohne SharedArrayBuffer) · „Teilen → Video sichern“ legt das Video in die Fotos-App |

---

## 2. Vor der Reise – Checkliste

Mach das **zu Hause mit WLAN**, am besten 1–2 Wochen vorher:

- [ ] **App online stellen** (Vercel, siehe Abschnitt 3) – dauert ca. 10 Minuten
- [ ] **App auf dem iPad installieren** (Safari → Teilen → „Zum Home-Bildschirm“, Abschnitt 4)
- [ ] App einmal vom Home-Bildschirm öffnen und warten, bis oben **„✈️ offline bereit“** steht
- [ ] **Medien-Pakete erstellen** mit dem Asset-Downloader auf deinem PC (siehe [`../downloader/README.md`](../downloader/README.md))
- [ ] Pakete aufs iPad bringen und in SeaCut **importieren** (Abschnitt 5)
- [ ] Prüfen, dass oben **„🔒 dauerhaft“** steht (sonst einmal darauf tippen)
- [ ] Den **Offline-Test** aus Abschnitt 6 einmal komplett machen
- [ ] Kopfhörer mit Kabel/Lightning/USB-C oder AirPods einpacken (für Voiceover-Aufnahmen mit Musik)
- [ ] Genug freien iPad-Speicher lassen: Pakete (≈ 3–4 GB) + ca. 150 MB pro Minute exportiertes Video

---

## 3. Deployment auf Vercel

Vercel ist kostenlos für private Projekte und liefert automatisch HTTPS (wichtig: Mikrofon und Offline-Modus funktionieren in Safari nur über HTTPS).

### Variante A – über die Vercel-Webseite (am einfachsten)

1. Gehe auf **vercel.com** und melde dich mit deinem **GitHub-Konto** an.
2. Klicke **„Add New…“ → „Project“**.
3. Wähle das Repository **`Flipper-`** und klicke **„Import“**.
4. Ganz wichtig: Bei **„Root Directory“** auf **„Edit“** klicken und **`video-editor`** auswählen.
5. „Framework Preset“ steht automatisch auf **Vite**. Build Command `npm run build`, Output Directory `dist` – nichts ändern.
6. Klicke **„Deploy“** und warte ca. 1–2 Minuten.
7. Du bekommst eine Adresse wie `https://seacut-xyz.vercel.app`. Diese Adresse brauchst du auf dem iPad.

> Bei jedem neuen Commit auf dem gewählten Branch baut Vercel die App automatisch neu.
> Den Branch (z. B. `main`) stellst du unter **Settings → Git → Production Branch** ein.

### Variante B – mit der Vercel-Kommandozeile

```bash
npm i -g vercel
cd video-editor
vercel          # beim ersten Mal: Projekt anlegen, Fragen mit Enter bestätigen
vercel --prod   # Produktions-Version veröffentlichen
```

Die Datei `vercel.json` sorgt dafür, dass der Service Worker (`sw.js`) nie veraltet aus dem Cache kommt.

---

## 4. Auf dem iPad installieren

1. Öffne die Vercel-Adresse in **Safari** (nicht in Chrome – nur Safari kann Web-Apps auf dem iPad installieren).
2. Tippe auf **Teilen** (Quadrat mit Pfeil) → **„Zum Home-Bildschirm“** → **„Hinzufügen“**.
3. Öffne SeaCut **vom Home-Bildschirm** (nicht im Safari-Tab!).
4. Warte, bis oben rechts **„✈️ offline bereit“** erscheint. Jetzt sind alle Programmteile (inkl. ffmpeg.wasm, ≈ 33 MB) gespeichert.
5. Tippe auf **„⚠️ nicht dauerhaft“**, falls das angezeigt wird. Bei installierten Web-Apps gewährt Safari dauerhaften Speicher meist automatisch.

> ⚠️ **Wichtig:** Benutze SeaCut immer über das Icon auf dem Home-Bildschirm. Safari-Tabs und der Home-Bildschirm haben **getrennte Speicher** – Projekte aus dem einen siehst du im anderen nicht. Außerdem kann Safari Daten von normalen Webseiten nach 7 Tagen ohne Besuch löschen; installierte Home-Bildschirm-Apps sind davon ausgenommen.

**Updates:** Wenn du eine neue Version veröffentlicht hast, öffne SeaCut einmal mit Internet. Die neue Version wird im Hintergrund geladen und beim nächsten Start aktiv. Deine Projekte und Medien bleiben erhalten.

---

## 5. Medien-Pakete aufs iPad bringen

Der Downloader erzeugt Dateien wie `seacut-musik-1.zip`, `seacut-sounds-1.zip`, `seacut-bilder-1.zip`, `seacut-overlays-1.zip` (je max. 2 GB).

So kommen sie aufs iPad:

- **AirDrop** vom Mac → landet in der Dateien-App unter „Downloads“
- **USB-Kabel** am Windows-PC: iTunes / Apple-Geräte-App → Dateifreigabe, oder einen **USB-Stick/SSD** direkt ans iPad (USB-C)
- **iCloud Drive**: Dateien hochladen, auf dem iPad in der Dateien-App lange drücken → **„Laden“** (damit sie wirklich auf dem iPad liegen und nicht nur in der Cloud!)

Dann in SeaCut: **„📦 Mediathek verwalten“ → „ZIP-Paket importieren“** → Pakete auswählen (Mehrfachauswahl geht).
Ein 2-GB-Paket braucht je nach iPad ein paar Minuten. App dabei geöffnet lassen.
Nach dem Import kannst du die ZIP-Dateien in der Dateien-App löschen, um Platz zu sparen.

Eigene ZIPs gehen auch ohne `library.json`: Ordnernamen wie `music/episch/…`, `sfx/whoosh/…`, `images/…`, `overlays/…` werden automatisch erkannt.

Zum schnellen Ausprobieren gibt es **„✨ Demo-Paket erzeugen“**: 6 Musik-Loops, 6 Sounds, 6 Hintergründe und 2 Overlays, die die App selbst (offline) erzeugt.

---

## 6. Offline-Test-Checkliste (Flugmodus)

Mach diesen Test **zu Hause**, damit du auf dem Schiff keine Überraschung erlebst:

1. [ ] SeaCut einmal **mit Internet** vom Home-Bildschirm öffnen, warten bis **„✈️ offline bereit“** angezeigt wird.
2. [ ] SeaCut komplett schließen (in der App-Übersicht nach oben wischen).
3. [ ] **Flugmodus an** (Kontrollzentrum) – auch **WLAN aus**.
4. [ ] SeaCut vom Home-Bildschirm öffnen → Projektliste erscheint.
5. [ ] **„＋ Neues Projekt“** antippen.
6. [ ] Unter **„Bilder“** ca. 10 Bilder antippen (je 3 s → ~30 s), unter **„Meine“** ein eigenes Video aus der Fotos-App hinzufügen, bis die Timeline **ca. 60 Sekunden** lang ist.
7. [ ] Unter **„Überg.“** auf **„🎲 Allen Schnitten Übergänge geben“** tippen.
8. [ ] Unter **„Musik“** einen Song vorhören (▶) und mit **＋** hinzufügen.
9. [ ] Auf **„🎙️ Voiceover“** tippen, Mikrofon erlauben, ~20 Sekunden sprechen, **Stopp**. Die Musik wird beim Abspielen automatisch leiser (Ducking).
10. [ ] Unter **„Text“** einen Titel hinzufügen und in der Vorschau verschieben.
11. [ ] **Leertaste** bzw. ▶ – Vorschau läuft flüssig mit Ton.
12. [ ] **„Exportieren“** → „Export starten“ → warten (auf einem iPad Pro meist 1–3 Minuten für 60 s).
13. [ ] **„📲 Teilen / In Fotos sichern“** → „Video sichern“ → Video in der Fotos-App prüfen (Bild, Ton, Länge 60 s).
14. [ ] App schließen, wieder öffnen → das Projekt ist noch da (Autosave).

Wenn alles klappt: ✅ du bist bereit für die Reise.

---

## 7. Bedienung

**Aufbau (iPad quer):** links Mediathek · Mitte Vorschau · rechts Bearbeiten · unten Timeline.
Im Hochformat teilen sich Mediathek und Bearbeiten eine Spalte (umschalten oben).

- **Medien hinzufügen:** In der Mediathek antippen. Bilder/Videos werden auf der Video-Spur **hinter dem Clip am Abspielkopf** eingefügt – so kannst du einfach der Reihe nach antippen.
- **Clip auswählen:** antippen → rechts erscheinen alle Einstellungen.
- **Verschieben:** Clip mit Finger/Pencil ziehen. Die Video-Spur ist „magnetisch“ (keine Lücken; Reihenfolge per Ziehen ändern). Audio und Text lassen sich frei platzieren und rasten an Clip-Kanten und am Abspielkopf ein.
- **Zuschneiden:** ausgewählten Clip an den **weißen Griffen** links/rechts ziehen.
- **Teilen:** Abspielkopf setzen → **„✂︎ Teilen“** (oder Taste **S**).
- **Spulen:** oben in der Zeitleiste (Lineal) tippen oder ziehen.
- **Zoom der Timeline:** mit zwei Fingern auf der Timeline auf-/zuziehen, oder − / ＋.
- **Übergang:** Video-Clip ab dem 2. Clip auswählen → rechts „Übergang davor“ oder Tab „Überg.“.
- **Text verschieben:** Textclip auswählen und in der Vorschau ziehen (rastet in der Mitte ein).
- **Ducking & Gesamtlautstärke:** Nichts auswählen (Esc oder leere Stelle der Timeline antippen) → rechts „Projekt-Einstellungen“.
- **Höhe der Timeline:** am Griff über der Timeline ziehen.
- Der **rote gestrichelte Bereich** in der Timeline markiert das Videoende: Musik dahinter wird im Export abgeschnitten.

**Tipps für gutes Voiceover:** Kopfhörer tragen (sonst nimmt das Mikro die Musik mit auf), ca. 20–30 cm Abstand zum iPad, in der Kabine statt an Deck (Wind!). Der Pegel sollte beim Sprechen im grünen bis gelben Bereich liegen.

---

## 8. Tastaturkürzel

| Taste | Aktion |
| --- | --- |
| **Leertaste** / K | Abspielen / Pause |
| **⌘ Z** | Rückgängig |
| **⇧ ⌘ Z** / ⌘ Y | Wiederholen |
| **S** / ⌘ B | Teilen am Abspielkopf |
| **⌫** / Entf | Auswahl löschen |
| **⌘ D** | Clip duplizieren |
| **← / →** | 1 Bild zurück / vor |
| **⇧ ← / ⇧ →** | 1 Sekunde zurück / vor |
| Pos1 / Ende | Anfang / Ende |
| **+ / −** | Timeline zoomen |
| **R** | Voiceover aufnehmen |
| **⌘ E** | Exportieren |
| **⌘ S** | Sofort speichern |
| Esc | Auswahl aufheben |

---

## 9. Speicher & Datensicherheit

- **Medien** liegen im **OPFS** (Origin Private File System, der private Dateispeicher der App), **Projekte & Metadaten** in **IndexedDB**.
- Beim Start fragt SeaCut nach **dauerhaftem Speicher** (`navigator.storage.persist()`), oben siehst du freien und belegten Platz.
- Pakete lassen sich unter „Mediathek verwalten“ wieder **löschen**, um Platz zu schaffen.
- Exportierte Videos werden zusätzlich im App-Speicher abgelegt; sichere sie trotzdem immer über „Teilen → Video sichern“ in der Fotos-App.
- ⚠️ Wenn du SeaCut vom Home-Bildschirm löschst, sind **alle Projekte und Medien weg**.

---

## 10. Probleme lösen

| Problem | Lösung |
| --- | --- |
| „⏳ Offline-Cache …“ verschwindet nicht | Einmal mit Internet öffnen und 1 Minute warten. ffmpeg.wasm ist ≈ 33 MB groß. |
| Mikrofon geht nicht | iPad-Einstellungen → Safari → Mikrofon → „Erlauben“. Bei der Home-Bildschirm-App beim ersten Mal „Erlauben“ tippen. |
| Kein Ton in der Vorschau | Einmal auf ▶ tippen (iPadOS erlaubt Ton erst nach einer Berührung), Lautstärke prüfen. |
| Export bricht ab | App im Vordergrund lassen, iPad nicht sperren (SeaCut hält den Bildschirm während des Exports wach). Andere Apps schließen. |
| Export sehr langsam | Wenn „Video: ffmpeg.wasm“ angezeigt wird, fehlt WebCodecs (iPadOS < 16.4) → iPadOS aktualisieren. |
| Eigenes Video schwarz | iPhone-Videos in HEVC/HDR: in der Fotos-App „Bearbeiten“ → speichern, oder unter Einstellungen → Kamera → Formate → „Maximale Kompatibilität“. |
| Projekte weg | Wurde SeaCut im Safari-Tab statt vom Home-Bildschirm geöffnet? Das sind getrennte Speicher. |

**Bekannte Grenzen:** Geschwindigkeitsänderungen verändern auch die Tonhöhe (wie bei einer Kassette). Sehr große Videos (> 600 MB) werden ohne Originalton verwendet.

**Lizenz-Hinweis:** CC0-Medien darfst du frei verwenden. Pixabay-Medien stehen unter der Pixabay Content License (Nutzung in eigenen Videos erlaubt, Weiterverkauf der Datei selbst nicht). Eine Liste aller Quellen erstellt der Downloader in `CREDITS.csv`. Auch bei CC0-Musik kann TikTok in seltenen Fällen fälschlich Urheberrechtsansprüche melden – dann mit der CREDITS-Liste widersprechen.

---

## 11. Für Entwickler

```bash
cd video-editor
npm install
npm run dev          # Entwicklungsserver
npm run build        # Produktions-Build nach dist/ (inkl. Service Worker)
npm run preview      # Build lokal testen (http://localhost:4173)
npm run test:e2e     # Playwright-End-to-End-Test (vorher build)
```

Der E2E-Test prüft u. a.: Offline-Start aus dem Service-Worker-Cache, OPFS, Demo-Paket, ZIP-Import, Clips/Übergänge/Filter/Text, Undo/Redo, Teilen, Voiceover (Fake-Mikrofon), Vorschau, Export über WebCodecs **und** über den ffmpeg.wasm-Fallback (geprüft mit ffprobe: H.264 1080×1920 + AAC) sowie dass **keine externe Netzwerkanfrage** stattfindet.

**Technik:** Vite · React · TypeScript · Tailwind · vite-plugin-pwa (Workbox, kompletter Precache) · Dexie (IndexedDB) · OPFS (Worker mit `createSyncAccessHandle`) · fflate (Streaming-Unzip im Worker) · @tanstack/react-virtual · WebGL2-Renderer · Web Audio (Ducking als Gain-Kurve, identisch in Vorschau und Export) · WebCodecs + mp4-muxer · @ffmpeg/ffmpeg (Single-Thread-Core).

```
video-editor/src/
  storage/   OPFS-Dateien (Worker), persist()/estimate()
  db/        Dexie-Datenbank (Assets, Projekte, Pakete)
  library/   ZIP-Import (Worker), Thumbnails, Waveforms, Demo-Paket
  engine/    WebGL-Renderer, Shader (Übergänge/Filter), Text, Audio-Mix, Wiedergabe
  export/    WebCodecs-Export, ffmpeg.wasm-Fallback
  store/     Projekt-Zustand mit Undo/Redo + Autosave, Bearbeitungsaktionen
  components/ Oberfläche (Projekte, Mediathek, Vorschau, Timeline, Inspector, Aufnahme, Export)
```

**`library.json`-Format** (für eigene Pakete):

```json
{
  "format": "seacut-library", "version": 1, "name": "Mein Paket",
  "items": [
    { "id": "song-1", "file": "music/episch/song.m4a", "type": "audio", "category": "music", "mood": "episch",
      "title": "Großes Finale", "tags": ["orchester", "trailer"], "duration": 132.5,
      "source": "Freesound", "sourceUrl": "https://…", "author": "…", "license": "CC0 1.0", "licenseUrl": "https://…",
      "peaks": [0.1, 0.4, …] },
    { "id": "bild-1", "file": "images/meer.jpg", "thumb": "thumbs/images/meer.jpg", "type": "image", "category": "image",
      "title": "Meer", "tags": ["ozean"], "width": 1280, "height": 1920, "source": "Pixabay", "license": "Pixabay Content License" }
  ]
}
```

`category`: `music` · `sfx` · `image` · `overlay` — `mood` (Musik): spannend · traurig · episch · chill · horror · lustig — `sub` (Sounds): whoosh · hit · riser · ambience · ui
