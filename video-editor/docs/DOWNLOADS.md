# Download-Liste: Was einmal aus dem Internet geladen werden muss

Alles Weitere läuft offline. Am besten lädst du die Dateien zu Hause im WLAN, **vor** der Reise. Die Größen sind die tatsächlichen Dateigrößen der Pakete.

## KI-Modelle (in der App: Startseite → Download-Center)

| Name | Link (Quelle) | Größe | Wofür | Installation |
| --- | --- | --- | --- | --- |
| Untertitel-KI „Whisper tiny“ (8-bit) | https://huggingface.co/Xenova/whisper-tiny | ≈ 45 MB | Automatische Untertitel, Teleprompter- und Voiceover-Text erkennen | Download-Center → Untertitel-Modell → Laden. Ohne WLAN am iPad geht es auch so: am PC `npm run model` (Ordner `downloader`) ausführen, dann das ZIP im Download-Center unter „Aus ZIP“ übernehmen. |
| Vorlesestimme „Thorsten“ (Piper) | https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/de/de_DE/thorsten/medium | ≈ 63 MB | Deutsche Offline-Stimme für Skripte und die Story Factory (männlich, beste Qualität) | Download-Center → Vorlesestimme → Laden. Alternativ am PC `npm run model -- stimme`, dann das ZIP importieren. |
| Vorlesestimme „Kerstin“ / „Ramona“ | https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/de/de_DE | je ≈ 63 MB | Weibliche Offline-Stimmen | wie oben (`kerstin` bzw. `ramona`) |
| Vorlesestimme „Eva“ (klein) | https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/de/de_DE/eva_k/x_low | ≈ 21 MB | Spart Speicher, klingt etwas robotischer | wie oben (`eva`) |
| Bild-KI „CLIP“ (8-bit) | https://huggingface.co/Xenova/clip-vit-base-patch32 | ≈ 152 MB | Erkennt, was in Bildern und Videos zu sehen ist, und vergibt Stichwörter. Story Factory und Auto-Schnitt finden damit passendes Material. | Download-Center → Bild-KI → Laden, oder am PC `npm run model -- bildki` |

Lizenzen: Whisper und CLIP stehen unter MIT. Die Piper-Stimmen haben die Lizenz der jeweiligen Stimme; sie steht auf der Hugging-Face-Seite (Thorsten: CC0).

## Medien (lizenzfrei, auch für TikTok)

Siehe README, Abschnitt „Medien besorgen“: Download-Center mit Pixabay- und Freesound-Schlüssel, PC-Downloader für große Mengen und die Liste empfohlener Seiten im Data Center unter „Importieren“.

Ohne Internet erzeugt easyCut außerdem selbst:
- 816 Übergänge, 1.050 Hintergründe, 540 Looks
- Musik, Sounds und Sticker
- bewegte Overlays, darunter Lichtstrahlen, Nebel, Staub, Glühwürmchen, Filmbrand und Asche

Das geht unter Data Center → Erzeugen.

## Was nicht automatisch installiert werden kann
- **Native Begleit-App** (für Arbeiten direkt auf einer externen SSD): Dafür braucht man Xcode auf einem Mac und ein Apple-Entwicklerkonto (99 €/Jahr). Sie ist nicht Teil dieser Web-App. Siehe `docs/STATUS.md`, Abschnitt 3.
- **Großes Sprachmodell (LLM)**: Das ist absichtlich nicht enthalten, weil es 1–4 GB groß ist und auf dem iPhone instabil läuft. Die KI-Funktionen arbeiten regelbasiert.
