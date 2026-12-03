// Empfohlene, kostenlose Material-Quellen (zum selbst Herunterladen) – mit Lizenz-Hinweis und Ziel in easyCut
export interface Recommended {
  id: string; name: string; url: string; what: string; license: string; where: string; tip?: string;
}
export const RECOMMENDED: Recommended[] = [
  { id: 'pixabay-key', name: 'Pixabay – kostenloser API-Schlüssel', url: 'https://pixabay.com/api/docs/', what: 'Schaltet im Download-Center tausende Videos, Bilder und Musik frei, die easyCut selbst lädt.', license: 'Pixabay-Lizenz: kostenlos, auch kommerziell, ohne Namensnennung', where: 'Download-Center → Schlüssel eintragen', tip: 'Kostenlos anmelden, Schlüssel steht dann oben auf der Seite.' },
  { id: 'freesound-key', name: 'Freesound – kostenloser API-Schlüssel', url: 'https://freesound.org/apiv2/apply', what: 'Riesige Geräusch-Sammlung (Whoosh, Klicks, Natur …) direkt im Download-Center.', license: 'Nur CC0-Sounds werden geladen – frei ohne Namensnennung', where: 'Download-Center → Schlüssel eintragen' },
  { id: 'pixabay-music', name: 'Pixabay Musik', url: 'https://pixabay.com/music/', what: 'Hintergrundmusik nach Stimmung – einzeln als MP3 laden.', license: 'Pixabay-Lizenz (frei, auch für TikTok)', where: 'Data Center → Importieren → Dateien (landet unter Musik)' },
  { id: 'pixabay-sfx', name: 'Pixabay Soundeffekte', url: 'https://pixabay.com/sound-effects/', what: 'Übergangs-, Bewegungs- und Klick-Geräusche als MP3.', license: 'Pixabay-Lizenz', where: 'Data Center → Importieren → Dateien' },
  { id: 'mixkit-sfx', name: 'Mixkit Soundeffekte', url: 'https://mixkit.co/free-sound-effects/', what: 'Sehr saubere Whooshes, Swipes, Transitions, UI-Klicks.', license: 'Mixkit-Lizenz: kostenlos, ohne Namensnennung', where: 'Data Center → Importieren → Dateien' },
  { id: 'mixkit-music', name: 'Mixkit Musik', url: 'https://mixkit.co/free-stock-music/', what: 'Kurze, moderne Musikstücke für Reels und TikToks.', license: 'Mixkit-Lizenz', where: 'Data Center → Importieren → Dateien' },
  { id: 'mixkit-video', name: 'Mixkit Videos', url: 'https://mixkit.co/free-stock-video/', what: 'Hochkant- und Querformat-Clips (Meer, Reisen, Natur, Menschen).', license: 'Mixkit-Lizenz', where: 'Data Center → Importieren → Dateien (unter Videos)' },
  { id: 'kenney-audio', name: 'Kenney Audio-Pakete', url: 'https://kenney.nl/assets/category:Audio', what: 'Hunderte Klick-, Interface- und Spiel-Geräusche als ZIP.', license: 'CC0 – völlig frei', where: 'Data Center → Importieren → ZIP-Paket', tip: 'Die Dateien sind .ogg – auf iPhone/iPad werden sie beim Import automatisch geprüft; falls nicht abspielbar, die .wav-Varianten nehmen.' },
  { id: 'coverr', name: 'Coverr', url: 'https://coverr.co', what: 'Stimmungsvolle Video-Hintergründe, gut für Text-Videos.', license: 'Coverr-Lizenz: kostenlos, ohne Namensnennung', where: 'Data Center → Importieren → Dateien' },
  { id: 'google-fonts', name: 'Google Fonts', url: 'https://fonts.google.com', what: 'Über 1.500 Schriftarten für Titel und Untertitel.', license: 'SIL Open Font License – frei nutzbar', where: 'Startseite → Text & Schriften → Schrift importieren (.ttf)' },
];
