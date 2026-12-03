// Story Factory: Skript → Produktionsplan (Szenen, Zeiten, Suchbegriffe, Stimmung, Sounds, Quellen-Pflicht).
// Rein regelbasiert und offline. Erfindet KEINE Fakten: erkennt nur Behauptungen, die eine Quelle brauchen.
import { uid } from '../types';
import { keywords, splitScript } from '../ai/script';

export const STORY_TOPICS = [
  { id: 'wahr', label: 'Unglaubliche wahre Geschichte' }, { id: 'geschichte', label: 'Historisches Ereignis' },
  { id: 'ueberleben', label: 'Überlebensgeschichte' }, { id: 'mystery', label: 'Mysteriöses Ereignis' },
  { id: 'menschen', label: 'Außergewöhnliche Menschen' }, { id: 'truecrime', label: 'True Crime' },
  { id: 'katastrophe', label: 'Katastrophe & Rettung' }, { id: 'entdeckung', label: 'Ungewöhnliche Entdeckung' },
] as const;
export type TopicId = (typeof STORY_TOPICS)[number]['id'];

export interface Scene {
  id: string;
  text: string;
  /** geschätzte bzw. gemessene Sprechzeit in Sekunden */
  dur: number;
  /** Suchbegriffe für Material (deutsch + englisch für Stock-Seiten) */
  search: string[];
  shot: string;
  mood: string;
  sfx: string[];
  transition: string;
  motion: 'zoomin' | 'zoomout' | 'panleft' | 'panright' | 'punch';
  /** Behauptungen, die belegt werden müssen (Zahlen, Jahre, Namen, Superlative) */
  claims: string[];
  source?: string;
  /** Szene zeigt eine Illustration statt echter Aufnahmen → wird gekennzeichnet */
  illustration?: boolean;
  media: string[];
  chosen?: number;
}
export interface StoryPlan { id: string; title: string; topic: TopicId; script: string; scenes: Scene[]; createdAt: number }

// Begriffe → englische Suchwörter (für Pixabay/Pexels zu Hause)
const EN: Record<string, string> = {
  meer: 'ocean', schiff: 'ship', sturm: 'storm', nacht: 'night', stadt: 'city', krieg: 'war', soldat: 'soldier', feuer: 'fire', brand: 'fire',
  eis: 'ice', eisberg: 'iceberg', berg: 'mountain', wald: 'forest', wüste: 'desert', flugzeug: 'airplane', zug: 'train', auto: 'car',
  polizei: 'police', gericht: 'courtroom', gefängnis: 'prison', mord: 'crime scene', detektiv: 'detective', zeitung: 'newspaper', archiv: 'archive',
  karte: 'map', höhle: 'cave', expedition: 'expedition', rettung: 'rescue', hubschrauber: 'helicopter', boot: 'boat', insel: 'island',
  wissenschaftler: 'scientist', labor: 'laboratory', schatz: 'treasure', ruine: 'ruins', pyramide: 'pyramid', explosion: 'explosion', regen: 'rain',
  erdbeben: 'earthquake', flut: 'flood', vulkan: 'volcano', kind: 'child', familie: 'family', mann: 'man', frau: 'woman', brief: 'letter', foto: 'old photo',
};
const MOODS: [RegExp, string][] = [
  [/mord|tot|leiche|verschwand|verschwunden|rätsel|mysteri|unheimlich|nie gefunden|spurlos/i, 'horror'],
  [/plötzlich|gefahr|angst|flucht|explosion|sturm|sank|brannte|krach|alarm|jagd/i, 'spannend'],
  [/trauer|verlor|starb|tränen|abschied|einsam|vermisst/i, 'traurig'],
  [/gerettet|überlebte|sieg|geschafft|triumph|wunder|held|entdeckte|unglaublich/i, 'episch'],
];
const SFX: [RegExp, string][] = [
  [/explosion|bombe|knall/i, 'impact'], [/sturm|wind|regen|gewitter|donner/i, 'ambience'], [/meer|welle|wasser|schiff|see\b/i, 'natur'],
  [/schuss|schüsse|waffe/i, 'hit'], [/plötzlich|auf einmal|schlag|krach/i, 'hit'], [/rätsel|geheimnis|unheimlich|nacht/i, 'riser'],
  [/jahre später|zeit verging|damals/i, 'whoosh'],
];
const TR: Record<string, string> = { horror: 'fadeblack', spannend: 'whipleft', traurig: 'dissolve', episch: 'zoomin', chill: 'crossfade' };

/** Sätze, die eine Quelle brauchen: Jahreszahlen, Zahlen/Mengen, Namen, Superlative, Zitate */
export function findClaims(text: string): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    const t = s.trim();
    if (!t) continue;
    const year = /\b(1[0-9]{3}|20[0-9]{2})\b/.test(t);
    const number = /\b\d+([.,]\d+)?\s*(%|prozent|menschen|tote|tage|jahre|meter|kilometer|km|stunden|millionen|tausend|passagiere)?/i.test(t);
    const name = /(?:^|\s)(?!Im|In|Am|Als|Der|Die|Das|Ein|Eine|Es|Er|Sie|Wir|Doch|Dann|Niemand|Plötzlich|Heute|Damals|Nach|Vor|Bis|Und|Aber|Was|Wie|Wer)[A-ZÄÖÜ][a-zäöüß]+\s+[A-ZÄÖÜ][a-zäöüß]+/.test(t);
    const superl = /\b(erste[nrs]?|größte[nrs]?|einzige[nrs]?|tödlichste[nrs]?|älteste[nrs]?|niemals zuvor|rekord)\b/i.test(t);
    const quote = /[„"].{8,}[“"]/.test(t);
    if (year || number || name || superl || quote) out.push(t);
  }
  return out;
}

function shotFor(text: string, topic: TopicId): string {
  if (/\b(1[0-9]{3}|19[0-9]{2})\b/.test(text)) return 'Archivbild, Zeitung oder Karte';
  if (/sagte|erzählte|erinnert|[„"]/.test(text)) return 'Porträt / Gesicht, langsamer Zoom';
  if (/stadt|ort|insel|land|küste|berg|meer/i.test(text)) return 'Landschaft / Luftaufnahme';
  if (topic === 'truecrime') return 'Dunkle Atmosphäre: Straße bei Nacht, Absperrband, Akten';
  if (topic === 'mystery') return 'Nebel, Wald, langsame Kamerafahrt';
  return 'Passendes Stimmungsbild';
}

export const estimate = (text: string) => +Math.max(2, text.split(/\s+/).filter(Boolean).length / 2.4 + 0.3).toFixed(1);

export function planStory(script: string, topic: TopicId, title = ''): StoryPlan {
  // Absätze bevorzugen; ohne Leerzeilen: je 2 Sätze eine Szene
  let parts = script.split(/\n\s*\n/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (parts.length < 2) {
    const sent = splitScript(script);
    parts = [];
    for (let i = 0; i < sent.length; i += 2) parts.push(sent.slice(i, i + 2).join(' '));
  }
  const motions: Scene['motion'][] = ['zoomin', 'panright', 'zoomout', 'panleft'];
  const scenes: Scene[] = parts.map((text, i) => {
    const kw = keywords(text).slice(0, 6);
    const raw = text.toLowerCase().split(/[^a-zäöüß]+/).filter((w) => EN[w]);
    const mood = MOODS.find(([re]) => re.test(text))?.[1] ?? (topic === 'truecrime' || topic === 'mystery' ? 'spannend' : 'episch');
    const sfx = [...new Set(SFX.filter(([re]) => re.test(text)).map(([, s]) => s))].slice(0, 2);
    const search = [...new Set([...raw, ...kw])].slice(0, 6);
    const en = [...new Set(raw.map((w) => EN[w]))];
    return {
      id: uid(), text, dur: estimate(text),
      search: [...search, ...en.map((e) => `${e} (en)`)],
      shot: shotFor(text, topic), mood, sfx,
      transition: i === 0 ? 'none' : TR[mood] ?? 'crossfade',
      motion: /plötzlich|explosion|schlag|krach/i.test(text) ? 'punch' : motions[i % motions.length],
      claims: findClaims(text), media: [],
    };
  });
  return { id: uid(), title, topic, script, scenes, createdAt: Date.now() };
}

/** Vorherrschende Stimmung für die Hintergrundmusik */
export function mainMood(p: StoryPlan): string {
  const w = new Map<string, number>();
  for (const s of p.scenes) w.set(s.mood, (w.get(s.mood) ?? 0) + s.dur);
  return [...w.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'episch';
}

/** Offene Quellen: Szenen mit Behauptungen, aber ohne Quelle */
export const openSources = (p: StoryPlan) => p.scenes.filter((s) => s.claims.length && !s.source?.trim());

/** Material-Einkaufsliste (zum Suchen/Laden zu Hause) */
export function shoppingList(p: StoryPlan): string {
  return p.scenes.map((s, i) => `Szene ${i + 1} (${s.dur.toFixed(0)} s, ${s.shot}): ${s.search.join(', ')}${s.sfx.length ? ` · Sounds: ${s.sfx.join(', ')}` : ''}`).join('\n');
}
