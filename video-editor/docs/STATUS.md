# easyCut – Bestandsaufnahme, Plan und Grenzen

Stand: Dezember 2026. Ehrlich gehalten: **✅ funktioniert und ist getestet**, **🟡 teilweise**, **❌ fehlt**, **⛔ technisch auf iPad/Safari nicht möglich**.

## 1. Technische Bestandsaufnahme

**Aufbau:** Progressive Web App (läuft in Safari, „Zum Home-Bildschirm“), React + TypeScript + Vite, Zustand-Store, IndexedDB (Dexie, Datenbank „seacut“) für Projekte/Metadaten, **OPFS** (privates Dateisystem des Browsers) für Mediendateien, **WebGL2**-Renderer für Vorschau und Export, **WebCodecs + mp4-muxer** für den Export, Web Audio für Ton, Service Worker für Offline-Betrieb. Rund 210 Quelldateien / 20.000 Zeilen, 186 Unit-Tests, 1 großer Browser-Test (Handy + Tablet, ~170 Prüfungen).

| Bereich | Stand |
| --- | --- |
| Timeline: beliebig viele Video-/Overlay-/Text-/Voice-/Musik-/Sound-Spuren, Effekt-Ebenen | ✅ |
| Drag & Drop aus der Mediathek, Teilen, Trimmen, Roll/Slip/Slide, Ripple, Magnet + Vibration, Marker, In/Out | ✅ |
| Mehrfachauswahl, Gruppen, Kopieren/Einfügen (auch projektübergreifend) | ✅ |
| Keyframes (Position, Größe, Drehung, Deckkraft), eigene Animationen bauen/speichern (≈ 35 + eigene) | ✅ |
| Tempo, 5 Tempokurven, Rückwärts, Standbild | ✅ |
| Masken, Green Screen, Person freistellen, Bewegung verfolgen | ✅ |
| Farbseite (Räder, Kurven, HSL, Pipette, Waveform/Vektorskop, LUTs) | ✅ |
| Wellenformen, Multicam mit Ton-Synchronisierung, Proxys | ✅ |
| Undo/Redo, Autosave, Sicherungsstände, Absturz-Wiederherstellung | ✅ |
| Presets, eigene Vorlagen, 27 Vorlagen in 10 Kategorien | ✅ |
| Mischpult, Ducking, EQ/Hall/Echo, Rauschen entfernen, Lautheit −14 LUFS | ✅ |
| Voiceover mit Pegel + Übersteuerungswarnung | ✅ (ohne Pause/Fortsetzen → **neu in M1**) |
| Untertitel (Whisper offline), KI-Studio: Auto-Schnitt, Voiceover/Skript → Video, Anweisungen, Vorlesestimme, Bild-KI | ✅ (Stimme/Bild-KI: Download auf dem Gerät nötig) |
| Data Center: Kategorien, Stichwörter, Favoriten, Ordner, Vorschau, Format/Größe/Lizenz, Umbenennen/Ersetzen/Verschieben/Massenlöschen, ZIP-Import, Backup | ✅ |
| Duplikaterkennung | ❌ → **M3** |
| Generatoren ohne Internet: 816 Übergangsmasken, 1.050 Hintergründe, 540 Looks, Musik, Sounds, Sticker, Loops | ✅ |
| Projektpakete (.seacut) exportieren/importieren, Archiv | ✅ |
| Anzeige fehlender Medien, Projektstatus | ❌ → **M3** |
| Export 9:16/16:9/1:1/…, 720p–4K, 24–60 fps, H.264/HEVC, Bitrate, Profile TikTok/Shorts/Reels | ✅ |
| Export einzelner Tonspuren / Voiceover | ❌ → **M3** |
| Posting-Planer mit Hashtag-Vorschlägen, Kalender-Erinnerung | ✅ (Titel/Beschreibung automatisch → **M3**) |
| Teleprompter, Szenenliste | ❌ → **M1** |
| Story Factory (Skript → Produktionsplan) | ❌ → **M2** |
| KI-Arbeitsmodi Assistent / Teilautomatisch / Autopilot | 🟡 → **M2** |
| iPhone als Kamera / Mikrofon | ❌ → **M4** |
| Hunderte Animationen, Partikel-/Licht-Overlays, Doku-/Shorts-Vorlagen | 🟡 → **M5** |

## 2. Priorisierter Plan

| Etappe | Inhalt | Warum diese Reihenfolge |
| --- | --- | --- |
| **M1** | Audio-Studio (Mikro-Test, Pause/Fortsetzen, Satz neu aufnehmen) + Teleprompter mit Szenenliste und Aufnahme | Grundlage für Story-Videos; nur Browser-APIs nötig |
| **M2** | Story Factory + KI-Modi | baut auf M1 und dem KI-Studio auf |
| **M3** | Fehlende Medien, Projektstatus, Duplikate, Tonspur-Export, Titel/Beschreibung/Hashtags | Sicherheit auf Reisen |
| **M4** | Camera Studio: iPhone als Kamera und Mikrofon | technisch am aufwendigsten |
| **M5** | Bibliothek ausbauen | reine Inhaltsarbeit |

## 3. Technische Grenzen (iPadOS / Safari) und Lösungen

**Speicher (100–200 GB):** Seit Safari 17 darf eine Web-App pro Herkunft bis zu **ca. 60 % des Gerätespeichers** belegen (alle Websites zusammen bis ca. 80 %). Auf einem iPad mit 512 GB sind 200 GB also möglich, auf 256 GB etwa 150 GB. Voraussetzungen: App über „Zum Home-Bildschirm“ starten (dann gilt die 7-Tage-Löschregel nicht) und in easyCut „Speicher dauerhaft“ antippen. **Externe SSD/USB-Sticks:** Safari kann nicht direkt auf externe Laufwerke schreiben (keine File-System-Access-API). Lösung in der App: Projekt- und Materialpakete als ZIP über „Teilen → In Dateien sichern“ auf die SSD legen und von dort wieder importieren. **Direktes Arbeiten auf der SSD** ginge nur mit einer nativen Begleit-App (Swift, „Files“-Zugriff mit Security-Scoped Bookmarks); dafür wären ein Mac mit Xcode und ein Apple-Entwicklerkonto nötig.

**iPhone als Kamera:** „Continuity Camera“ gibt es von Apple nur für Mac und Apple TV, nicht für das iPad. USB-Video vom iPhone zum iPad ist für Web-Apps ⛔. **Umsetzbar:** easyCut auf beiden Geräten öffnen, per QR-Code koppeln, Verbindung über **WebRTC im lokalen WLAN oder Persönlichen Hotspot** (ohne Internet, ohne Server). Die Aufnahme läuft in voller Qualität am iPhone und wird danach ans iPad übertragen. Fokus/Belichtung/Weißabgleich lassen sich in Safari nur eingeschränkt steuern (Zoom und Taschenlampe teilweise, manueller Fokus ⛔). Schiffs-WLANs trennen Geräte oft voneinander – dann den **Persönlichen Hotspot des iPhones** nutzen (verbraucht keine Daten, solange nichts ins Internet geht).

**iPhone mit EarPods als Mikrofon:** über dieselbe WebRTC-Verbindung (Ton des iPhones). Bluetooth-Audio zwischen iPhone und iPad ist für Web-Apps ⛔.

**Lokale Sprachmodelle (LLM):** WebLLM bräuchte 1–4 GB und WebGPU; auf dem iPhone instabil. Stattdessen regelbasierte deutsche Anweisungen und Planung (0 MB, sofort).

**Faktenprüfung (Story Factory):** Ohne Internet kann keine Software Fakten prüfen. Die App erfindet deshalb nichts: Jede Szene hat ein Quellenfeld, ungeprüfte Behauptungen werden markiert, und vor dem Export erscheint eine Liste offener Quellen. Illustrative Bilder werden mit „Illustration“ gekennzeichnet.

## 4. Was als Nächstes kommt
Siehe Etappen M1–M5 oben; nach jeder Etappe wird diese Datei aktualisiert.
