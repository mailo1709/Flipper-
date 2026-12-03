// Suche „Wohin willst du?“ – Einträge und Trefferbewertung (rein, ohne App-Zustand; testbar)
export interface CommandInfo { id: string; icon: string; label: string; hint?: string; words: string }

export const COMMAND_INFO: CommandInfo[] = [
  { id: 'p-library', icon: 'library', label: 'Mediathek', words: 'medien fotos videos bilder hinzufügen import sticker overlay' },
  { id: 'p-audio', icon: 'audio', label: 'Musik & Sounds', words: 'audio ton musik sound geräusch soundeffekt' },
  { id: 'p-text', icon: 'text', label: 'Text hinzufügen', words: 'titel schrift untertitel caption' },
  { id: 'p-effects', icon: 'effects', label: 'Effekte & Filter', words: 'filter look effekt glitch' },
  { id: 'p-transitions', icon: 'transitions', label: 'Übergänge', words: 'überblendung wipe transition blende' },
  { id: 'p-templates', icon: 'templates', label: 'Vorlagen', words: 'template muster' },
  { id: 'p-mixer', icon: 'mixer', label: 'Mischpult', words: 'lautstärke pegel fader ducking lautheit lufs balance solo stumm' },
  { id: 'p-my-library', icon: 'my-library', label: 'Meine Sachen', words: 'presets animationen vorlagen gespeichert eigene favoriten' },
  { id: 'p-project', icon: 'project', label: 'Projekt-Einstellungen', words: 'hintergrundfarbe bildrate fps ducking gesamtlautstärke' },
  { id: 'p-scopes', icon: 'scopes', label: 'Messanzeigen', words: 'wellenform histogramm vektorskop parade scopes' },
  { id: 'clip-color', icon: 'clip-color', label: 'Farbseite', words: 'farbe farbkorrektur grading räder kurven hsl lut look pipette vorher nachher helligkeit kontrast', hint: 'Clip' },
  { id: 'clip-filter', icon: 'clip-filter', label: 'Filter & Look', words: 'filter lut look stimmung anpassen', hint: 'Clip' },
  { id: 'clip-effect', icon: 'clip-effect', label: 'Effekte am Clip', words: 'glitch vhs wackeln blur unschärfe', hint: 'Clip' },
  { id: 'clip-transform', icon: 'clip-transform', label: 'Keyframes', words: 'keyframe position größe drehung deckkraft animieren bild in bild pip', hint: 'Clip' },
  { id: 'clip-presets', icon: 'clip-presets', label: 'Animationen & Presets', words: 'animation aufploppen einblenden preset meine', hint: 'Clip' },
  { id: 'clip-motion', icon: 'clip-motion', label: 'Bewegung (Ken Burns)', words: 'zoom schwenk ken burns wackeln shake', hint: 'Clip' },
  { id: 'clip-transition', icon: 'clip-transition', label: 'Übergang am Clip', words: 'überblendung übergang dauer', hint: 'Clip' },
  { id: 'clip-speed', icon: 'clip-speed', label: 'Tempo', words: 'geschwindigkeit zeitlupe slowmotion schneller rückwärts tempokurve', hint: 'Clip' },
  { id: 'clip-volume', icon: 'clip-volume', label: 'Lautstärke', words: 'leiser lauter ein ausblenden fade ton', hint: 'Clip' },
  { id: 'clip-audiofx', icon: 'clip-audiofx', label: 'Klang (EQ, Hall)', words: 'equalizer eq bass höhen hall echo verzerrung stereo mono', hint: 'Clip' },
  { id: 'clip-voice', icon: 'clip-voice', label: 'Stimme', words: 'stimmeffekt roboter radio monster', hint: 'Clip' },
  { id: 'clip-audio', icon: 'clip-audio', label: 'Audio-Werkzeuge', words: 'rauschen entfernen ton trennen lautheit', hint: 'Clip' },
  { id: 'clip-crop', icon: 'clip-crop', label: 'Zuschneiden & Drehen', words: 'crop zuschneiden spiegeln drehen format', hint: 'Clip' },
  { id: 'clip-mask', icon: 'clip-mask', label: 'Maske', words: 'maske kreis herz ausschnitt', hint: 'Clip' },
  { id: 'clip-chroma', icon: 'clip-chroma', label: 'Green Screen', words: 'greenscreen chroma key freistellen hintergrund', hint: 'Clip' },
  { id: 'clip-overlay', icon: 'clip-overlay', label: 'Mischen (Overlay)', words: 'deckkraft mischmodus blend', hint: 'Clip' },
  { id: 'clip-ai', icon: 'clip-ai', label: 'KI-Werkzeuge', words: 'ki künstliche intelligenz szenen stille auto farbe tracking verfolgen freistellen beat', hint: 'Clip' },
  { id: 'clip-textstyle', icon: 'clip-textstyle', label: 'Text-Stil', words: 'schrift farbe kontur box größe', hint: 'Clip' },
  { id: 'clip-anim', icon: 'clip-anim', label: 'Text-Animation', words: 'textanimation einblenden lauftext', hint: 'Clip' },
  { id: 'clip-basic', icon: 'clip-basic', label: 'Länge & Fades', words: 'dauer länge einblenden ausblenden fade', hint: 'Clip' },
  { id: 'split', icon: 'split', label: 'Teilen am Abspielkopf', words: 'schneiden cut trennen' },
  { id: 'adjust', icon: 'adjustLayer', label: 'Effekt-Ebene hinzufügen', words: 'einstellungsebene adjustment layer effekt über alles' },
  { id: 'paste', icon: 'paste', label: 'Einfügen', words: 'paste kopieren' },
  { id: 'draw', icon: 'draw', label: 'Zeichnen (Pencil)', words: 'malen stift pencil skizze kritzeln handschrift pfeil markieren' },
  { id: 'multicam', icon: 'multicam', label: 'Multicam (mehrere Kameras)', words: 'kamera winkel angle synchronisieren sync zwei handys interview podcast' },
  { id: 'p-project-proxy', icon: 'proxy', label: 'Proxys (flüssige Vorschau)', words: 'proxy ruckelt langsam 4k arbeitskopie flüssig performance' },
  { id: 'record', icon: 'record', label: 'Voiceover aufnehmen', words: 'mikrofon sprechen aufnahme stimme' },
  { id: 'subs', icon: 'text', label: 'Auto-Untertitel', words: 'untertitel transkript whisper captions' },
  { id: 'export', icon: 'export', label: 'Exportieren', words: 'speichern teilen video fertig rendern' },
  { id: 'planner', icon: 'home-planner', label: 'Posting-Planer', words: 'planen hochladen tiktok instagram youtube hashtags uhrzeit kalender veröffentlichen social media' },
  { id: 'keys', icon: 'keys', label: 'Tastenkürzel', words: 'tastatur shortcuts' },
  { id: 'pro', icon: 'edit', label: 'Einfach / Profi umschalten', words: 'profi modus layout ipad' },
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');

/** Treffer nach Güte: Name beginnt mit Suchwort > Wortanfang im Namen > Name enthält > Stichwort */
export function searchCommands<T extends CommandInfo>(q: string, list: T[]): T[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  const scored = list.map((c) => {
    const L = norm(c.label), W = norm(c.words);
    let s = 0;
    for (const w of words) {
      if (L.startsWith(w)) s += 5; else if (L.split(/[\s&()/-]+/).some((p) => p.startsWith(w))) s += 4; else if (L.includes(w)) s += 3;
      else if (W.split(/\s+/).some((p) => p.startsWith(w))) s += 2; else if (W.includes(w)) s += 1; else return { c, s: -1 };
    }
    return { c, s };
  }).filter((x) => x.s > 0);
  return scored.sort((a, b) => b.s - a.s).map((x) => x.c);
}
