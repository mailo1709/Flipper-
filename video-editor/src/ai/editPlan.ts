// Änderungs-Plan: Was würde eine KI-Aktion an der Timeline ändern? (rein rechnerisch, testbar)
// Grundlage für Vorschau → Bestätigen → ein Rückgängig-Schritt oder neue Projektversion.
import type { Clip, ProjectData, TrackKind } from '../types';

export type Scope = TrackKind | 'settings';
export interface Change { scope: Scope; kind: 'add' | 'remove' | 'change'; text: string }

export const SCOPE_LABEL: Record<Scope, string> = {
  video: 'Video', overlay: 'Overlay', text: 'Text', adjust: 'Effekte', voice: 'Voiceover', music: 'Musik', sfx: 'Sounds', settings: 'Projekt-Einstellungen',
};

const f1 = (n: number) => n.toFixed(1).replace('.', ',');
const at = (c: Clip) => `bei ${f1(c.start)} s`;
function name(c: Clip): string {
  if (c.text?.content) return `„${c.text.content.slice(0, 28)}${c.text.content.length > 28 ? '…' : ''}“`;
  return `${SCOPE_LABEL[c.track]}-Clip ${at(c)}`;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function clipChanges(a: Clip, b: Clip): string[] {
  const out: string[] = [];
  if (Math.abs(a.duration - b.duration) > 0.005) out.push(`Länge ${f1(a.duration)} → ${f1(b.duration)} s`);
  if (Math.abs(a.start - b.start) > 0.005) out.push(`verschoben ${f1(a.start)} → ${f1(b.start)} s`);
  if (Math.abs(a.volume - b.volume) > 0.005) out.push(`Lautstärke ${Math.round(a.volume * 100)} → ${Math.round(b.volume * 100)} %`);
  if (a.speed !== b.speed) out.push(`Tempo ${a.speed}× → ${b.speed}×`);
  if (!same(a.transitionIn, b.transitionIn)) out.push(b.transitionIn ? `Übergang ${b.transitionIn.type}` : 'Übergang entfernt');
  if (!same(a.keyframes, b.keyframes) || !same(a.kenBurns, b.kenBurns)) out.push(b.keyframes?.length || b.kenBurns ? 'Zoom/Bewegung' : 'Bewegung entfernt');
  if (!same(a.text, b.text)) out.push('Text/Stil');
  if (a.inPoint !== b.inPoint) out.push('anderer Ausschnitt');
  if (a.assetId !== b.assetId) out.push('anderes Medium');
  const known = new Set(['duration', 'start', 'volume', 'speed', 'transitionIn', 'keyframes', 'kenBurns', 'text', 'inPoint', 'assetId', 'lane']);
  const rest = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !known.has(k) && !same((a as any)[k], (b as any)[k]));
  if (rest.length) out.push('weitere Einstellungen');
  return out;
}

/** Unterschiede zwischen zwei Projektständen als verständliche Liste */
export function diffProject(a: ProjectData, b: ProjectData): Change[] {
  const out: Change[] = [];
  const A = new Map(a.clips.map((c) => [c.id, c])), B = new Map(b.clips.map((c) => [c.id, c]));
  for (const c of b.clips) {
    const o = A.get(c.id);
    if (!o) out.push({ scope: c.track, kind: 'add', text: `Neu: ${name(c)} (${f1(c.duration)} s)` });
    else { const ch = clipChanges(o, c); if (ch.length) out.push({ scope: c.track, kind: 'change', text: `${name(o)}: ${ch.join(', ')}` }); }
  }
  for (const c of a.clips) if (!B.has(c.id)) out.push({ scope: c.track, kind: 'remove', text: `Entfernt: ${name(c)}` });
  if (a.width !== b.width || a.height !== b.height) out.push({ scope: 'settings', kind: 'change', text: `Format ${a.width}×${a.height} → ${b.width}×${b.height}` });
  if (a.masterVolume !== b.masterVolume) out.push({ scope: 'settings', kind: 'change', text: 'Gesamtlautstärke' });
  if (!same(a.ducking, b.ducking)) out.push({ scope: 'settings', kind: 'change', text: 'Musik-Absenkung (Ducking)' });
  if (!same(a.loudness, b.loudness)) out.push({ scope: 'settings', kind: 'change', text: 'Lautheit angeglichen' });
  if (a.background !== b.background) out.push({ scope: 'settings', kind: 'change', text: 'Hintergrundfarbe' });
  return out;
}

/** Nur die gewählten Bereiche aus dem neuen Stand übernehmen, alles andere bleibt wie vorher */
export function mergeScopes(a: ProjectData, b: ProjectData, scopes: Set<Scope>): ProjectData {
  const base: ProjectData = JSON.parse(JSON.stringify(scopes.has('settings') ? b : { ...b, width: a.width, height: a.height, masterVolume: a.masterVolume, ducking: a.ducking, loudness: a.loudness, background: a.background }));
  base.clips = JSON.parse(JSON.stringify([...a.clips.filter((c) => !scopes.has(c.track)), ...b.clips.filter((c) => scopes.has(c.track))]));
  return base;
}
