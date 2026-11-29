// Storytelling-Vorlagen: Hook-Text, Spannungsmusik und Untertitel sind vorplatziert
import { db } from '../db/db';
import type { Clip, ProjectData, TextStyle } from '../types';
import { defaultText, TEXT_PRESETS } from '../engine/text';
import { baseClip } from './actions';

interface TplText { at: number; dur: number; preset: string; content: string; patch?: Partial<TextStyle> }
export interface Template { id: string; label: string; icon: string; desc: string; music?: string; sfx?: { sub: string; at: number }[]; texts: TplText[]; filter?: string }

export const TEMPLATES: Template[] = [
  { id: 'mystery', label: 'Mystery-Story', icon: '🕵️', desc: 'Hook oben, Spannungsmusik, 4 Untertitel', music: 'spannend', sfx: [{ sub: 'riser', at: 1.5 }, { sub: 'impact', at: 3 }],
    texts: [
      { at: 0, dur: 3, preset: 'Hook oben', content: 'Diese Geschichte lässt mich nicht mehr los …' },
      { at: 3, dur: 4, preset: 'Karaoke-Untertitel', content: 'Alles begann in einer Nacht auf See' },
      { at: 7, dur: 4, preset: 'Karaoke-Untertitel', content: 'Niemand konnte es erklären' },
      { at: 11, dur: 4, preset: 'Karaoke-Untertitel', content: 'Bis ich das hier gefunden habe' },
      { at: 15, dur: 3, preset: 'Teil 2', content: 'Teil 2 folgt' },
    ] },
  { id: 'horror', label: 'Horror-Story', icon: '👻', desc: 'Grusel-Titel, Horror-Musik & Sounds', music: 'horror', filter: 'horror', sfx: [{ sub: 'horror', at: 0.2 }, { sub: 'hit', at: 6 }],
    texts: [
      { at: 0, dur: 3, preset: 'Horror', content: 'Öffne niemals diese Tür' },
      { at: 3, dur: 4, preset: 'Grusel-Untertitel', content: 'Es war 3 Uhr nachts …' },
      { at: 7, dur: 4, preset: 'Grusel-Untertitel', content: 'und dann hörte ich es wieder' },
      { at: 11, dur: 3, preset: 'Warnung', content: '⚠ Nichts für schwache Nerven' },
    ] },
  { id: 'travel', label: 'Kreuzfahrt-Vlog', icon: '🛳️', desc: 'Tages-Titel, Chill-Musik, Untertitel', music: 'chill', filter: 'golden', sfx: [{ sub: 'ambience', at: 0 }],
    texts: [
      { at: 0, dur: 3, preset: 'Elegant', content: 'Tag 1 auf See' },
      { at: 3, dur: 4, preset: 'Untertitel', content: 'Heute erkunden wir das Schiff' },
      { at: 7, dur: 4, preset: 'Untertitel', content: 'Das Highlight kommt am Ende 👀' },
    ] },
  { id: 'facts', label: 'Top-5-Fakten', icon: '🔢', desc: 'Hook + Countdown 5…1', music: 'episch', sfx: [1, 4, 7, 10, 13].map((at) => ({ sub: 'whoosh', at })),
    texts: [
      { at: 0, dur: 2.5, preset: 'Hook oben', content: '5 Fakten, die du nicht kennst' },
      ...[5, 4, 3, 2, 1].map((n, i) => ({ at: 2.5 + i * 3, dur: 3, preset: 'Große Zahl', content: String(n) })),
    ] },
  { id: 'beforeafter', label: 'Vorher / Nachher', icon: '↔️', desc: 'Zwei Beschriftungen mit Wisch-Übergang', music: 'lustig',
    texts: [
      { at: 0, dur: 3, preset: 'Breaking News', content: 'Vorher', patch: { y: 0.12 } },
      { at: 3, dur: 3, preset: 'Breaking News', content: 'Nachher', patch: { y: 0.12, boxColor: 'rgba(22,163,74,0.95)' } },
    ] },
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
