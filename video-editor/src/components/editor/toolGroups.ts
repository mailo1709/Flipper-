// Werkzeuge ordnen: wichtigste direkt in der Leiste, alles andere gruppiert unter „Alle“ (höchstens 2 Tipper)
import type { Clip } from '../../types';
import type { ClipTool } from './clipTools';
import { activeFx } from '../../engine/activeFx';

/** Gruppen im „Alle“-Fenster (Reihenfolge = Anzeige) */
export const TOOL_GROUPS: { id: string; label: string; ids: string[] }[] = [
  { id: 'text', label: 'Text', ids: ['clip-text', 'clip-textstyle', 'clip-anim'] },
  { id: 'cut', label: 'Schneiden & Länge', ids: ['clip-basic', 'clip-speed', 'clip-crop', 'freeze', 'copy', 'group'] },
  { id: 'look', label: 'Look & Farbe', ids: ['clip-fx', 'clip-filter', 'clip-color', 'clip-effect', 'clip-transition', 'clip-overlay', 'clip-adjust', 'clip-mask', 'clip-chroma'] },
  { id: 'motion', label: 'Bewegung & Animation', ids: ['clip-presets', 'clip-motion', 'clip-transform', 'layer-front', 'layer-back'] },
  { id: 'sound', label: 'Ton', ids: ['clip-volume', 'clip-audiofx', 'clip-audio', 'clip-voice'] },
  { id: 'ai', label: 'KI', ids: ['clip-ai'] },
];

/** Die wichtigsten Werkzeuge je Clip-Art (in dieser Reihenfolge direkt in der Leiste) */
export function priorityFor(c: Clip, kind?: string): string[] {
  // Liegen Effekte auf dem Clip, steht „Effekte“ (alle aktiven Effekte, ein/aus) ganz vorne
  const fx = activeFx(c).length ? ['clip-fx'] : [];
  return [...fx, ...basePriority(c, kind)];
}
function basePriority(c: Clip, kind?: string): string[] {
  if (c.text) return ['clip-text', 'clip-textstyle', 'clip-anim', 'clip-presets', 'clip-basic'];
  if (c.track === 'adjust') return ['clip-filter', 'clip-color', 'clip-effect', 'clip-adjust', 'clip-basic'];
  if (c.track === 'voice' || c.track === 'music' || c.track === 'sfx') return ['clip-volume', 'clip-audiofx', 'clip-speed', 'clip-voice', 'clip-basic'];
  if (c.track === 'overlay') return ['clip-overlay', 'clip-transform', 'clip-presets', 'clip-mask', 'clip-chroma'];
  if (kind === 'video') return ['clip-filter', 'clip-speed', 'clip-volume', 'clip-transition', 'clip-color'];
  return ['clip-filter', 'clip-motion', 'clip-transition', 'clip-color', 'clip-presets'];
}

// Zuletzt benutzte Werkzeuge (pro Gerät) – das letzte rückt nach vorne
const KEY = 'seacut.lastTools';
export function recentTools(): string[] { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }
export function rememberTool(id: string) {
  try { localStorage.setItem(KEY, JSON.stringify([id, ...recentTools().filter((x) => x !== id)].slice(0, 8))); } catch { /* privat */ }
}

/** Werkzeuge für die Leiste: zuletzt benutztes (falls passend) + Prioritätsliste, auf `n` begrenzt */
export function quickTools(c: Clip, kind: string | undefined, tools: ClipTool[], n: number): ClipTool[] {
  const byId = new Map(tools.map((t) => [t.id, t]));
  const order = [...recentTools().slice(0, 1), ...priorityFor(c, kind)];
  const out: ClipTool[] = [];
  for (const id of order) { const t = byId.get(id); if (t && !out.includes(t)) out.push(t); if (out.length >= n) break; }
  return out;
}

/** Alle Werkzeuge nach Gruppen (unbekannte landen unter „Mehr“) */
export function groupedTools(tools: ClipTool[]): { id: string; label: string; tools: ClipTool[] }[] {
  const used = new Set<string>();
  const out = TOOL_GROUPS.map((g) => ({ id: g.id, label: g.label, tools: g.ids.map((id) => tools.find((t) => t.id === id)).filter(Boolean) as ClipTool[] }));
  out.forEach((g) => g.tools.forEach((t) => used.add(t.id)));
  const rest = tools.filter((t) => !used.has(t.id));
  if (rest.length) out.push({ id: 'more', label: 'Mehr', tools: rest });
  return out.filter((g) => g.tools.length);
}
