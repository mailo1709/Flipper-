// Creator Memory – rein rechnerischer Teil: Was nutzt du in deinen Projekten? (testbar, ohne Browser)
import type { ProjectData, TextStyle } from '../types';

export type Tally = Record<string, number>;
export interface Stats {
  transitions: Tally; fonts: Tally; subLooks: Tally; moods: Tally; filters: Tally; luts: Tally; effects: Tally; formats: Tally; styles: Tally;
  zoom: [number, number]; // [Clips mit Zoom/Bewegung, Video-Clips gesamt]
}
export type Category = Exclude<keyof Stats, 'zoom'>;
export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'subLooks', label: 'Untertitel-Stil' }, { id: 'fonts', label: 'Schriften' }, { id: 'transitions', label: 'Übergänge' },
  { id: 'moods', label: 'Musik-Stimmung' }, { id: 'styles', label: 'Schnitt-Stil (KI-Regie)' }, { id: 'filters', label: 'Filter' },
  { id: 'luts', label: 'Looks (LUT)' }, { id: 'effects', label: 'Effekte' }, { id: 'formats', label: 'Formate' },
];

/** Diese Felder machen einen Untertitel-Look aus */
const LOOK: (keyof TextStyle)[] = ['font', 'size', 'color', 'highlightColor', 'outlineColor', 'outlineWidth', 'bold', 'uppercase', 'box', 'boxColor', 'animIn', 'y'];
export const lookKey = (t: TextStyle) => JSON.stringify(Object.fromEntries(LOOK.map((k) => [k, t[k] ?? null])));
export function lookLabel(key: string): string {
  try { const l = JSON.parse(key); return `${l.font}, ${l.size}px, ${l.color}${l.highlightColor ? ' / ' + l.highlightColor : ''}${l.uppercase ? ', GROSS' : ''}${l.box ? ', Kasten' : ''}`; } catch { return key; }
}

export const empty = (): Stats => ({ transitions: {}, fonts: {}, subLooks: {}, moods: {}, filters: {}, luts: {}, effects: {}, formats: {}, styles: {}, zoom: [0, 0] });
const add = (t: Tally, k?: string | null, n = 1) => { if (k) t[k] = (t[k] ?? 0) + n; };

export function statsOf(d: ProjectData, moodOf: (assetId: string) => string | undefined = () => undefined): Stats {
  const s = empty();
  for (const c of d.clips) {
    if (c.transitionIn) add(s.transitions, c.transitionIn.type);
    if (c.text) {
      add(s.fonts, c.text.font);
      if (c.autoSub) add(s.subLooks, lookKey(c.text));
    }
    if (c.filter && c.filter !== 'none') add(s.filters, c.filter);
    if (c.lut) add(s.luts, c.lut);
    if (c.effect && c.effect !== 'none') add(s.effects, c.effect);
    if (c.track === 'music' && c.assetId) add(s.moods, moodOf(c.assetId));
    if (c.track === 'video') { s.zoom[1]++; if (c.keyframes?.length || c.kenBurns) s.zoom[0]++; }
  }
  // Untertitel zählen pro Projekt nur einmal je Look (sonst gewinnt das Projekt mit den meisten Wörtern)
  for (const k of Object.keys(s.subLooks)) s.subLooks[k] = 1;
  add(s.formats, `${d.width}×${d.height}`);
  add(s.styles, (d.aiDirector as { style?: string } | undefined)?.style);
  return s;
}

export function merge(list: Stats[], removed: Partial<Record<Category, string[]>> = {}): Stats {
  const out = empty();
  for (const s of list) {
    for (const { id } of CATEGORIES) for (const [k, n] of Object.entries(s[id] ?? {})) if (!removed[id]?.includes(k)) add(out[id], k, n);
    out.zoom[0] += s.zoom?.[0] ?? 0; out.zoom[1] += s.zoom?.[1] ?? 0;
  }
  return out;
}

export const top = (t: Tally, n = 3) => Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, n);

/** „Mein Stil“ auf ein Projekt anwenden (Untertitel-Look, Schrift der übrigen Texte, Lieblingsübergang). Gibt zurück, was geändert wurde. */
export function applyStyle(d: ProjectData, m: Stats): string[] {
  const done: string[] = [];
  const look = top(m.subLooks, 1)[0]?.[0];
  const subs = d.clips.filter((c) => c.text && c.autoSub);
  if (look && subs.length) {
    const l = JSON.parse(look) as Partial<TextStyle>;
    for (const c of subs) for (const k of LOOK) if (l[k] !== null && l[k] !== undefined) (c.text as any)[k] = l[k];
    done.push(`${subs.length} Untertitel im Lieblings-Stil`);
  }
  const font = top(m.fonts, 1)[0]?.[0];
  const titles = d.clips.filter((c) => c.text && !c.autoSub && c.text.font !== font);
  if (font && titles.length) { titles.forEach((c) => (c.text!.font = font)); done.push(`${titles.length} Texte in ${font}`); }
  const tr = top(m.transitions, 1)[0]?.[0];
  const trs = d.clips.filter((c) => c.transitionIn && c.transitionIn.type !== tr);
  if (tr && trs.length) { trs.forEach((c) => (c.transitionIn = { ...c.transitionIn!, type: tr as any })); done.push(`${trs.length} Übergänge als „${tr}“`); }
  return done;
}
