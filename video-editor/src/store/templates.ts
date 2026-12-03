// Storytelling-Vorlagen: Hook-Text, Spannungsmusik und Untertitel sind vorplatziert
import { db } from '../db/db';
import type { Clip, ProjectData, TextStyle } from '../types';
import { defaultText, TEXT_PRESETS } from '../engine/text';
import { baseClip } from './actions';

interface TplText { at: number; dur: number; preset: string; content: string; patch?: Partial<TextStyle> }
export const TEMPLATE_CATEGORIES = ['Storytelling', 'Horror & Mystery', 'Reise & Vlog', 'Wissen & Fakten', 'Humor', 'Liebe & Gefühle', 'Werbung & Business', 'Intro & Outro', 'Sport & Action', 'Untertitel & Lauftext'] as const;
export type TemplateCategory = typeof TEMPLATE_CATEGORIES[number];

export interface Template { id: string; label: string; icon: string; desc: string; category: TemplateCategory; music?: string; sfx?: { sub: string; at: number }[]; texts: TplText[]; filter?: string }

export const TEMPLATES: Template[] = [
  { id: 'mystery', category: 'Horror & Mystery', label: 'Mystery-Story', icon: '🕵️', desc: 'Hook oben, Spannungsmusik, 4 Untertitel', music: 'spannend', sfx: [{ sub: 'riser', at: 1.5 }, { sub: 'impact', at: 3 }],
    texts: [
      { at: 0, dur: 3, preset: 'Hook oben', content: 'Diese Geschichte lässt mich nicht mehr los …' },
      { at: 3, dur: 4, preset: 'Karaoke-Untertitel', content: 'Alles begann in einer Nacht auf See' },
      { at: 7, dur: 4, preset: 'Karaoke-Untertitel', content: 'Niemand konnte es erklären' },
      { at: 11, dur: 4, preset: 'Karaoke-Untertitel', content: 'Bis ich das hier gefunden habe' },
      { at: 15, dur: 3, preset: 'Teil 2', content: 'Teil 2 folgt' },
    ] },
  { id: 'horror', category: 'Horror & Mystery', label: 'Horror-Story', icon: '👻', desc: 'Grusel-Titel, Horror-Musik & Sounds', music: 'horror', filter: 'horror', sfx: [{ sub: 'horror', at: 0.2 }, { sub: 'hit', at: 6 }],
    texts: [
      { at: 0, dur: 3, preset: 'Horror', content: 'Öffne niemals diese Tür' },
      { at: 3, dur: 4, preset: 'Grusel-Untertitel', content: 'Es war 3 Uhr nachts …' },
      { at: 7, dur: 4, preset: 'Grusel-Untertitel', content: 'und dann hörte ich es wieder' },
      { at: 11, dur: 3, preset: 'Warnung', content: '⚠ Nichts für schwache Nerven' },
    ] },
  { id: 'travel', category: 'Reise & Vlog', label: 'Kreuzfahrt-Vlog', icon: '🛳️', desc: 'Tages-Titel, Chill-Musik, Untertitel', music: 'chill', filter: 'golden', sfx: [{ sub: 'ambience', at: 0 }],
    texts: [
      { at: 0, dur: 3, preset: 'Elegant', content: 'Tag 1 auf See' },
      { at: 3, dur: 4, preset: 'Untertitel', content: 'Heute erkunden wir das Schiff' },
      { at: 7, dur: 4, preset: 'Untertitel', content: 'Das Highlight kommt am Ende 👀' },
    ] },
  { id: 'facts', category: 'Wissen & Fakten', label: 'Top-5-Fakten', icon: '🔢', desc: 'Hook + Countdown 5…1', music: 'episch', sfx: [1, 4, 7, 10, 13].map((at) => ({ sub: 'whoosh', at })),
    texts: [
      { at: 0, dur: 2.5, preset: 'Hook oben', content: '5 Fakten, die du nicht kennst' },
      ...[5, 4, 3, 2, 1].map((n, i) => ({ at: 2.5 + i * 3, dur: 3, preset: 'Große Zahl', content: String(n) })),
    ] },
  { id: 'beforeafter', category: 'Humor', label: 'Vorher / Nachher', icon: '↔️', desc: 'Zwei Beschriftungen mit Wisch-Übergang', music: 'lustig',
    texts: [
      { at: 0, dur: 3, preset: 'Breaking News', content: 'Vorher', patch: { y: 0.12 } },
      { at: 3, dur: 3, preset: 'Breaking News', content: 'Nachher', patch: { y: 0.12, boxColor: 'rgba(22,163,74,0.95)' } },
    ] },
  // ── Storytelling ──
  { id: 'storytime', category: 'Storytelling', label: 'Storytime', icon: '📖', desc: 'Hook, 5 Wort-für-Wort-Untertitel, Teil 2', music: 'spannend', sfx: [{ sub: 'whoosh', at: 2.8 }],
    texts: [
      { at: 0, dur: 3, preset: 'Hook oben', content: 'Storytime: Das glaubt mir keiner', patch: { animIn: 'pop', loop: 'pulse' } },
      ...['Es war unser dritter Tag', 'und plötzlich ging das Licht aus', 'alle schauten sich an', 'dann hörten wir es', 'direkt unter uns'].map((t, i) => ({ at: 3 + i * 3, dur: 3, preset: 'Karaoke-Untertitel', content: t, patch: { animIn: 'words' as const } })),
      { at: 18, dur: 3, preset: 'Teil 2', content: 'Teil 2 → Folgen!' },
    ] },
  { id: 'chapters', category: 'Storytelling', label: 'Kapitel-Geschichte', icon: '📚', desc: '3 Kapitel mit Titelkarten', music: 'episch', filter: 'cinematic', sfx: [0, 6, 12].map((at) => ({ sub: 'impact', at })),
    texts: [1, 2, 3].flatMap((n, i) => [
      { at: i * 6, dur: 2, preset: 'Kapitel', content: `Kapitel ${n}`, patch: { animIn: 'rise' as const } },
      { at: i * 6 + 2, dur: 4, preset: 'Untertitel', content: ['Der Anfang', 'Die Wendung', 'Das Ende'][i] },
    ]) },
  { id: 'truestory', category: 'Storytelling', label: 'Wahre Geschichte (Doku)', icon: '🎞', desc: 'Hook, Ort & Jahr, 3 Untertitel, Quellen am Ende', music: 'spannend', filter: 'cinematic', sfx: [{ sub: 'riser', at: 1 }, { sub: 'impact', at: 2.6 }, { sub: 'whoosh', at: 13 }],
    texts: [
      { at: 0, dur: 2.6, preset: 'Hook oben', content: 'Diese Geschichte ist wirklich passiert', patch: { animIn: 'words' as const } },
      { at: 2.6, dur: 2.4, preset: 'Schreibmaschine', content: 'Ort · Jahr' },
      { at: 5, dur: 3, preset: 'Untertitel', content: 'Was geschah?' },
      { at: 8, dur: 3, preset: 'Untertitel', content: 'Die Wendung' },
      { at: 11, dur: 3, preset: 'Untertitel', content: 'Wie es ausging' },
      { at: 14, dur: 3, preset: 'Minimal', content: 'Quellen: …' },
    ] },
  { id: 'zeitstrahl', category: 'Wissen & Fakten', label: 'Zeitstrahl', icon: '🗓', desc: '3 Jahreszahlen mit Ereignis – für Geschichte & Doku', music: 'episch', filter: 'cinematic', sfx: [0, 4, 8].map((at) => ({ sub: 'impact', at })),
    texts: [0, 1, 2].flatMap((i) => [
      { at: i * 4, dur: 1.6, preset: 'Große Zahl', content: ['Jahr 1', 'Jahr 2', 'Jahr 3'][i], patch: { animIn: 'pop' as const } },
      { at: i * 4 + 1.4, dur: 2.6, preset: 'Untertitel', content: ['Was passierte zuerst', 'Was sich änderte', 'Was daraus wurde'][i] },
    ]) },
  { id: 'ueberleben', category: 'Storytelling', label: 'Überlebens-Tage', icon: '🧭', desc: 'Tag 1 · Tag 7 · Tag 30 mit Untertiteln', music: 'episch', filter: 'drama', sfx: [0, 5, 10].map((at) => ({ sub: 'hit', at })),
    texts: [0, 1, 2].flatMap((i) => [
      { at: i * 5, dur: 1.8, preset: 'Kapitel', content: ['Tag 1', 'Tag 7', 'Tag 30'][i], patch: { animIn: 'rise' as const } },
      { at: i * 5 + 1.8, dur: 3.2, preset: 'Untertitel', content: ['Die Lage', 'Die größte Gefahr', 'Die Rettung'][i] },
    ]) },
  { id: 'pov', category: 'Storytelling', label: 'POV', icon: '👁', desc: 'POV-Titel + Untertitel', music: 'chill',
    texts: [
      { at: 0, dur: 4, preset: 'Gelb TikTok', content: 'POV: Du wachst auf einem Schiff auf', patch: { animIn: 'drop' } },
      { at: 4, dur: 4, preset: 'Untertitel', content: 'und das Meer ist spiegelglatt' },
    ] },
  // ── Horror & Mystery ──
  { id: 'creepypasta', category: 'Horror & Mystery', label: 'Creepypasta', icon: '🩸', desc: 'Zittriger Titel, Glitch, dunkle Untertitel', music: 'horror', filter: 'horror', sfx: [{ sub: 'horror', at: 0 }, { sub: 'riser', at: 8 }, { sub: 'hit', at: 11 }],
    texts: [
      { at: 0, dur: 3, preset: 'Horror', content: 'Lies das nicht nachts', patch: { animIn: 'glitch', loop: 'shake' } },
      { at: 3, dur: 4, preset: 'Grusel-Untertitel', content: 'Die Kabine neben uns war leer', patch: { animIn: 'typewriter' } },
      { at: 7, dur: 4, preset: 'Grusel-Untertitel', content: 'trotzdem klopfte es jede Nacht', patch: { animIn: 'typewriter' } },
      { at: 11, dur: 2, preset: 'Warnung', content: 'Um 3:33 Uhr', patch: { loop: 'blink' } },
    ] },
  { id: 'unsolved', category: 'Horror & Mystery', label: 'Ungelöster Fall', icon: '🗂', desc: 'Akten-Look, Fakten, Frage am Ende', music: 'spannend', filter: 'noir', sfx: [{ sub: 'hit', at: 0 }],
    texts: [
      { at: 0, dur: 3, preset: 'Schreibmaschine', content: 'FALL #1987 – UNGELÖST' },
      { at: 3, dur: 4, preset: 'Untertitel', content: 'Ein Schiff. 23 Passagiere.' },
      { at: 7, dur: 4, preset: 'Untertitel', content: 'Am Morgen waren es nur noch 22.' },
      { at: 11, dur: 3, preset: 'Zitat', content: 'Was ist passiert?' },
    ] },
  // ── Reise & Vlog ──
  { id: 'dayinlife', category: 'Reise & Vlog', label: 'Ein Tag mit mir', icon: '☀️', desc: 'Uhrzeiten + Tagesablauf', music: 'chill', filter: 'warm',
    texts: ['07:00 Sonnenaufgang', '09:30 Frühstück an Deck', '13:00 Landgang', '18:00 Abendessen', '22:00 Sternenhimmel'].map((t, i) => ({ at: i * 3, dur: 3, preset: 'Minimal', content: t, patch: { animIn: 'slideleft' as const, y: 0.82 } })) },
  { id: 'portday', category: 'Reise & Vlog', label: 'Hafen-Tag', icon: '⚓', desc: 'Ortsname groß, Untertitel', music: 'chill', filter: 'golden', sfx: [{ sub: 'natur', at: 0 }],
    texts: [
      { at: 0, dur: 3, preset: 'Elegant', content: 'Willkommen in …', patch: { animIn: 'fade' } },
      { at: 3, dur: 3, preset: 'Titel Fett', content: 'STADTNAME', patch: { animIn: 'pop' } },
      { at: 6, dur: 4, preset: 'Untertitel', content: 'Unsere Highlights des Tages' },
    ] },
  { id: 'packing', category: 'Reise & Vlog', label: 'Packliste', icon: '🧳', desc: 'Checkliste mit Haken', music: 'lustig', sfx: [2, 4, 6, 8].map((at) => ({ sub: 'ui', at })),
    texts: [
      { at: 0, dur: 2, preset: 'Hook oben', content: 'Was ich für 2 Wochen Kreuzfahrt einpacke' },
      ...['✅ Sonnencreme', '✅ Adapter', '✅ Seekrankheits-Tabletten', '✅ Kopfhörer'].map((t, i) => ({ at: 2 + i * 2, dur: 2, preset: 'Breaking News', content: t, patch: { animIn: 'bounce' as const } })),
    ] },
  // ── Wissen & Fakten ──
  { id: 'didyouknow', category: 'Wissen & Fakten', label: 'Wusstest du …?', icon: '💡', desc: 'Frage, Antwort, Quelle', music: 'episch', sfx: [{ sub: 'riser', at: 2 }, { sub: 'impact', at: 3 }],
    texts: [
      { at: 0, dur: 3, preset: 'Gelb TikTok', content: 'Wusstest du …?', patch: { loop: 'pulse' } },
      { at: 3, dur: 5, preset: 'Untertitel', content: 'Hier steht deine Antwort – mit Quelle belegen!', patch: { animIn: 'words' } },
    ] },
  { id: 'mythfact', category: 'Wissen & Fakten', label: 'Mythos oder Fakt', icon: '❓', desc: 'Mythos → Auflösung', music: 'spannend', sfx: [{ sub: 'hit', at: 4 }],
    texts: [
      { at: 0, dur: 4, preset: 'Breaking News', content: 'MYTHOS: Haie greifen Schiffe an', patch: { boxColor: 'rgba(220,38,38,0.95)' } },
      { at: 4, dur: 4, preset: 'Breaking News', content: 'FAKT: Das passiert so gut wie nie', patch: { boxColor: 'rgba(22,163,74,0.95)', animIn: 'spin' } },
    ] },
  // ── Humor ──
  { id: 'expectation', category: 'Humor', label: 'Erwartung vs. Realität', icon: '😅', desc: 'Zwei Teile mit Comic-Text', music: 'lustig', sfx: [{ sub: 'comedy', at: 3 }],
    texts: [
      { at: 0, dur: 3, preset: 'Comic', content: 'Erwartung', patch: { y: 0.15 } },
      { at: 3, dur: 3, preset: 'Comic', content: 'Realität', patch: { y: 0.15, animIn: 'bounce', loop: 'shake' } },
    ] },
  { id: 'nobody', category: 'Humor', label: 'Niemand: … / Ich: …', icon: '🤪', desc: 'Klassisches Meme-Format', music: 'lustig', sfx: [{ sub: 'comedy', at: 2 }],
    texts: [
      { at: 0, dur: 2, preset: 'Minimal', content: 'Niemand:', patch: { y: 0.12 } },
      { at: 2, dur: 4, preset: 'Gelb TikTok', content: 'Ich am Buffet um 6 Uhr:', patch: { y: 0.18, animIn: 'pop' } },
    ] },
  // ── Liebe & Gefühle ──
  { id: 'memories', category: 'Liebe & Gefühle', label: 'Erinnerungen', icon: '💞', desc: 'Weicher Look, Handschrift', music: 'traurig', filter: 'dream',
    texts: [
      { at: 0, dur: 4, preset: 'Handschrift', content: 'Momente, die bleiben', patch: { animIn: 'blur', loop: 'float' } },
      { at: 4, dur: 4, preset: 'Untertitel', content: 'Danke für diese Reise ❤️' },
    ] },
  { id: 'quote', category: 'Liebe & Gefühle', label: 'Zitat des Tages', icon: '💬', desc: 'Großes Zitat mit Autor', music: 'traurig', filter: 'matte',
    texts: [
      { at: 0, dur: 6, preset: 'Zitat', content: '„Das Meer heilt alles.“', patch: { animIn: 'words' } },
      { at: 2, dur: 4, preset: 'Minimal', content: '– Unbekannt', patch: { y: 0.62 } },
    ] },
  // ── Werbung & Business ──
  { id: 'product', category: 'Werbung & Business', label: 'Produkt-Vorstellung', icon: '🛍', desc: '3 Vorteile + Call-to-Action', music: 'episch', sfx: [{ sub: 'whoosh', at: 2 }, { sub: 'whoosh', at: 5 }, { sub: 'whoosh', at: 8 }],
    texts: [
      { at: 0, dur: 2, preset: 'Titel Fett', content: 'NEU', patch: { animIn: 'pop', loop: 'pulse' } },
      ...['✓ Schnell', '✓ Einfach', '✓ Offline'].map((t, i) => ({ at: 2 + i * 3, dur: 3, preset: 'Neon', content: t, patch: { animIn: 'slideright' as const } })),
      { at: 11, dur: 3, preset: 'Breaking News', content: 'Jetzt ausprobieren!', patch: { loop: 'heartbeat' } },
    ] },
  { id: 'sale', category: 'Werbung & Business', label: 'Angebot / Sale', icon: '🏷', desc: 'Prozent groß, Lauftext unten', music: 'lustig',
    texts: [
      { at: 0, dur: 6, preset: 'Große Zahl', content: '-50 %', patch: { animIn: 'bounce', loop: 'pulse' } },
      { at: 0, dur: 6, preset: 'Breaking News', content: 'NUR HEUTE  •  SOLANGE DER VORRAT REICHT  •  NUR HEUTE', patch: { loop: 'marquee', y: 0.88 } },
    ] },
  // ── Intro & Outro ──
  { id: 'intro', category: 'Intro & Outro', label: 'Kanal-Intro', icon: '🎬', desc: 'Name mit Glitch + Impact', music: 'episch', sfx: [{ sub: 'riser', at: 0 }, { sub: 'impact', at: 1.5 }],
    texts: [{ at: 1.5, dur: 3, preset: 'Neon', content: 'DEIN NAME', patch: { animIn: 'glitch', loop: 'pulse' } }] },
  { id: 'outro', category: 'Intro & Outro', label: 'Outro / Folgen', icon: '👋', desc: 'Danke + Folgen-Hinweis', music: 'chill',
    texts: [
      { at: 0, dur: 3, preset: 'Elegant', content: 'Danke fürs Zuschauen' },
      { at: 3, dur: 3, preset: 'Gelb TikTok', content: 'Folge für Teil 2 👆', patch: { animIn: 'bounce', loop: 'swing' } },
    ] },
  // ── Sport & Action ──
  { id: 'hype', category: 'Sport & Action', label: 'Hype-Montage', icon: '🔥', desc: 'Schnelle Zahlen, Impacts', music: 'episch', filter: 'drama', sfx: [0, 1, 2, 3].map((at) => ({ sub: 'impact', at })),
    texts: [
      ...['3', '2', '1'].map((n, i) => ({ at: i, dur: 1, preset: 'Große Zahl', content: n, patch: { animIn: 'zoom' as const } })),
      { at: 3, dur: 3, preset: 'Titel Fett', content: 'LOS GEHT’S', patch: { animIn: 'drop', loop: 'shake' } },
    ] },
  { id: 'challenge', category: 'Sport & Action', label: 'Challenge', icon: '🏆', desc: 'Challenge-Titel + Timer', music: 'spannend', sfx: [{ sub: 'ui', at: 0 }],
    texts: [
      { at: 0, dur: 3, preset: 'Breaking News', content: '24-Stunden-Challenge', patch: { animIn: 'slideleft' } },
      { at: 3, dur: 5, preset: 'Retro', content: 'Stunde 1', patch: { y: 0.1, loop: 'blink' } },
    ] },
  // ── Untertitel & Lauftext ──
  { id: 'ticker', category: 'Untertitel & Lauftext', label: 'Nachrichten-Ticker', icon: '📰', desc: 'Breaking-News-Balken + Lauftext', music: 'spannend',
    texts: [
      { at: 0, dur: 8, preset: 'Breaking News', content: 'EILMELDUNG', patch: { y: 0.8, loop: 'blink', loopSpeed: 0.6 } },
      { at: 0, dur: 8, preset: 'Untertitel', content: '+++ Neues vom Schiff +++ Wetter: sonnig, 28 °C +++ Nächster Hafen in 2 Tagen +++', patch: { loop: 'marquee', y: 0.88, box: true, boxColor: 'rgba(0,0,0,0.85)' } },
    ] },
  { id: 'karaoke', category: 'Untertitel & Lauftext', label: 'Karaoke-Untertitel', icon: '🎤', desc: '4 Untertitel Wort für Wort', music: 'chill',
    texts: ['Schreib hier deinen Text', 'Wort für Wort erscheint er', 'perfekt für Voiceover', 'oder nutze Auto-Untertitel'].map((t, i) => ({ at: i * 3, dur: 3, preset: 'Karaoke-Untertitel', content: t, patch: { animIn: 'words' as const } })) },
];

async function firstAsset(category: string, sub: string) {
  return db.assets.where('[category+sub]').equals([category, sub]).first();
}

/** Fügt die Clips einer Vorlage ab Zeit `at` in die Projektdaten ein */
export async function templateClips(tpl: Template, at = 0): Promise<{ clips: Clip[]; missing: string[] }> {
  const clips: Clip[] = [];
  const missing: string[] = [];
  for (const t of tpl.texts) {
    const p = TEXT_PRESETS.find((x) => x.label === t.preset)?.style ?? { kind: 'subtitle' as const };
    const text = { ...defaultText(p.kind), ...p, content: t.content, ...t.patch };
    clips.push(baseClip('text', at + t.at, t.dur, { text, volume: 0 }));
  }
  const end = Math.max(...tpl.texts.map((t) => t.at + t.dur));
  if (tpl.music) {
    const m = await firstAsset('music', tpl.music);
    if (m) clips.push(baseClip('music', at, Math.min(end + 2, m.duration ?? end), { assetId: m.id, volume: 0.4, fadeIn: 0.5, fadeOut: 1.5 }));
    else missing.push(`Musik „${tpl.music}“`);
  }
  for (const s of tpl.sfx ?? []) {
    const a = await firstAsset('sfx', s.sub);
    if (a) clips.push(baseClip('sfx', at + s.at, Math.min(a.duration ?? 1, 4), { assetId: a.id, volume: 0.8 }));
    else if (!missing.includes(`Sound „${s.sub}“`)) missing.push(`Sound „${s.sub}“`);
  }
  return { clips, missing };
}

export function applyFilterToVideos(d: ProjectData, filter?: string) {
  if (!filter) return;
  for (const c of d.clips) if (c.track === 'video' && (!c.filter || c.filter === 'none')) c.filter = filter;
}
