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
| Voiceover mit Pegel + Übersteuerungswarnung, Pause/Fortsetzen | ✅ |
| Untertitel (Whisper offline), KI-Studio: Auto-Schnitt, Voiceover/Skript → Video, Anweisungen, Vorlesestimme, Bild-KI | ✅ (Stimme/Bild-KI: Download auf dem Gerät nötig) |
| Data Center: Kategorien, Stichwörter, Favoriten, Ordner, Vorschau, Format/Größe/Lizenz, Umbenennen/Ersetzen/Verschieben/Massenlöschen, ZIP-Import, Backup | ✅ |
| Duplikaterkennung (Größe + SHA-256 über Anfang/Ende; Projekte werden auf das behaltene Medium umgestellt) | ✅ |
| Generatoren ohne Internet: 816 Übergangsmasken, 1.050 Hintergründe, 540 Looks, Musik, Sounds, Sticker, Loops | ✅ |
| Projektpakete (.seacut) exportieren/importieren, Archiv | ✅ |
| Fehlende Medien je Projekt prüfen, Projektstatus Idee/In Arbeit/Fertig/Gepostet | ✅ |
| Export 9:16/16:9/1:1/…, 720p–4K, 24–60 fps, H.264/HEVC, Bitrate, Profile TikTok/Shorts/Reels | ✅ |
| Ton einzeln als WAV: Gesamtton, nur Voiceover, Musik, Sounds, Originalton | ✅ |
| Posting-Planer, Kalender-Erinnerung, Titel/Beschreibung/Hashtags automatisch aus dem Projektinhalt | ✅ |
| Teleprompter: Schriftgröße, Tempo, Auto-Scroll, Spiegeln, Pause/Weiter, Abschnitte wiederholen, Aufnahme (Ton oder Kamera), Szenenliste aufgenommen/fehlt, mehrere Versuche, in die Timeline legen | ✅ |
| Story Factory: Skript → Szenen, Zeiten, Bildideen, Suchbegriffe (DE/EN), Musik-Stimmung, Sounds, Übergänge, Bewegung, Medien aus dem Data Center, Material-Liste, Behauptungen markieren + Quellenfeld, Illustrations-Kennzeichnung, Produktion mit Stimme/Teleprompter-Aufnahmen/Untertiteln/Musik/Sounds/Quellen-Einblendung | ✅ |
| KI-Arbeitsmodi: Assistent (Vorschläge prüfen), Teilautomatisch (Haken setzen, ausgewählte anwenden), Autopilot (Auto-Schnitt, Story Factory) | ✅ |
| iPhone als Kamera / Mikrofon (Kamera-Studio: QR-Kopplung, WebRTC im WLAN/Hotspot, Livebild, Fernauslösung, Vorne/Hinten, Auflösung, Bildrate, Zoom/Licht/Fokus soweit Safari freigibt, Pegel, freier Speicher, Aufnahme in voller Qualität am iPhone → Übertragung → Timeline) | ✅ (im Test mit zwei Browserfenstern geprüft; auf echten Geräten noch nicht) |
| Partikel-/Licht-Overlays (Lichtstrahlen, Nebel, Staub, Glühwürmchen, Lichtschwenk, Filmbrand, Regen auf Glas, Asche) + Doku-Vorlagen (Wahre Geschichte, Zeitstrahl, Überlebens-Tage) | ✅ |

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

## 4. Fortschritt
- **M1 erledigt:** Teleprompter + Aufnahme-Pause.
- **M2 erledigt:** Story Factory + KI-Modi.
- **M3 erledigt:** fehlende Medien, Projektstatus, Duplikate, WAV-Export einzelner Spuren, Beitrags-Vorschläge.
- **M4 erledigt:** Kamera-Studio.
- **M5 erledigt:** neue Overlays, Doku-Vorlagen und die Download-Liste (`docs/DOWNLOADS.md`).
- **Offen / bewusst nicht gebaut:** native SSD-Begleit-App, großes Sprachmodell (siehe Abschnitt 3).

**Ehrliche Hinweise zu den neuen Funktionen:**
- Kamera-Studio: Beide Geräte müssen sich im Netz sehen können. Schiffs-WLANs blockieren das oft, dann hilft der Persönliche Hotspot des iPhones. Fokus, Belichtung und Weißabgleich erscheinen nur, wenn Safari die Regler meldet (Stand iOS 18 meist nur Zoom und Licht). Lange 4K-Aufnahmen brauchen je nach WLAN etwas Zeit zum Übertragen; der Fortschritt wird angezeigt.
- Die Story Factory plant regelbasiert, also ohne Sprachmodell. Sie schreibt keine Texte um und erfindet keine Fakten.
- Behauptungen (Jahreszahlen, Zahlen, Namen, Superlative, Zitate) werden nur *markiert*. Prüfen musst du selbst.
- Titel- und Hashtag-Vorschläge stammen ausschließlich aus deinem Projekt: Titel, Texte, Untertitel, Skript und Stichwörter der Medien.
- Der Assistent nutzt die vorhandenen Werkzeuge: Stille entfernen, Auto-Farbe, Szenen teilen, Lautheit, Musik, Titel, Lücken schließen und Format. Jede Änderung ist ein normaler Bearbeitungsschritt mit Rückgängig.
