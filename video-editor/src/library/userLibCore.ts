// „Meine Sachen“: eigene Animationen, Presets und Vorlagen – reine Funktionen (ohne Speicher/Oberfläche, testbar)
import type { Clip, KeyEase, Keyframe, ProjectData, Transform } from '../types';
import { uid } from '../types';
import { IDENTITY } from '../engine/motion';

// ───────────── Animationen ─────────────
/** Ein Schritt einer Animation – RELATIV zur Ausgangslage des Clips (dx/dy verschieben, sm/om multiplizieren, dr dreht) */
export interface AnimKey { t: number; dx: number; dy: number; sm: number; dr: number; om: number; ease?: KeyEase }
/**
 * mode „stretch“: t = Anteil der Cliplänge (0..1) – passt sich jeder Länge an
 * mode „start“: t = Sekunden ab Clipanfang (Einblenden), „end“: t = Sekunden vor Clipende (Ausblenden)
 */
export interface Animation { mode: 'stretch' | 'start' | 'end'; keys: AnimKey[] }

/** Ausgangslage eines Clips (bei Text: Textposition) */
export function baseTransform(c: Clip): Transform {
  if (c.text) return { x: c.text.x, y: c.text.y, scale: 1, rotation: 0, opacity: 1 };
  return { ...IDENTITY, ...c.transform };
}

/** Keyframes eines Clips als wiederverwendbare Animation speichern */
export function animationFromClip(c: Clip, mode: Animation['mode']): Animation | null {
  const ks = [...(c.keyframes ?? [])].sort((a, b) => a.t - b.t);
  if (ks.length < 2) return null;
  const b = baseTransform(c);
  const first = ks[0].t, last = ks[ks.length - 1].t;
  const keys = ks.map((k) => ({
    t: mode === 'stretch' ? k.t / Math.max(0.001, c.duration) : mode === 'start' ? k.t - first : last - k.t,
    dx: k.x - b.x, dy: k.y - b.y, sm: b.scale ? k.scale / b.scale : 1, dr: k.rotation - b.rotation, om: b.opacity ? k.opacity / b.opacity : 1, ease: k.ease,
  }));
  return { mode, keys: keys.map((k) => ({ ...k, t: Math.round(k.t * 1000) / 1000 })) };
}

/** Animation auf einen Clip übertragen → Keyframes (Zeiten passend zur Cliplänge) */
export function keyframesFor(c: Clip, a: Animation): Keyframe[] {
  const b = baseTransform(c);
  const D = c.duration;
  const out = a.keys.map((k) => {
    const t = a.mode === 'stretch' ? k.t * D : a.mode === 'start' ? Math.min(D, k.t) : Math.max(0, D - k.t);
    return { t: Math.round(t * 1000) / 1000, x: b.x + k.dx, y: b.y + k.dy, scale: b.scale * k.sm, rotation: b.rotation + k.dr, opacity: Math.max(0, Math.min(1, b.opacity * k.om)), ease: k.ease ?? 'ease' } as Keyframe;
  });
  // Doppelte Zeiten (sehr kurzer Clip) zusammenfassen
  return out.sort((x, y) => x.t - y.t).filter((k, i, arr) => i === 0 || k.t - arr[i - 1].t > 1e-3);
}

const K = (t: number, p: Partial<AnimKey>, ease: KeyEase = 'out'): AnimKey => ({ t, dx: 0, dy: 0, sm: 1, dr: 0, om: 1, ease, ...p });
/** Eingebaute Animationen (Startauswahl) */
export const BUILTIN_ANIMS: { id: string; label: string; icon: string; anim: Animation }[] = [
  { id: 'pop', label: 'Aufploppen', icon: '💥', anim: { mode: 'start', keys: [K(0, { sm: 0.3, om: 0 }), K(0.35, {}, 'bounce')] } },
  { id: 'zoomin', label: 'Reinzoomen', icon: '🔍', anim: { mode: 'start', keys: [K(0, { sm: 1.6, om: 0 }), K(0.5, {})] } },
  { id: 'slideL', label: 'Von links', icon: '⇢', anim: { mode: 'start', keys: [K(0, { dx: -0.8 }), K(0.45, {})] } },
  { id: 'slideR', label: 'Von rechts', icon: '⇠', anim: { mode: 'start', keys: [K(0, { dx: 0.8 }), K(0.45, {})] } },
  { id: 'slideUp', label: 'Von unten', icon: '⇡', anim: { mode: 'start', keys: [K(0, { dy: 0.6, om: 0 }), K(0.45, {})] } },
  { id: 'spin', label: 'Reindrehen', icon: '↻', anim: { mode: 'start', keys: [K(0, { dr: -180, sm: 0.2, om: 0 }), K(0.6, {})] } },
  { id: 'fadeout', label: 'Wegzoomen', icon: '⊙', anim: { mode: 'end', keys: [K(0.4, {}), K(0, { sm: 0.2, om: 0 }, 'in')] } },
  { id: 'pulse', label: 'Pulsieren', icon: '💓', anim: { mode: 'stretch', keys: [K(0, {}, 'ease'), K(0.25, { sm: 1.12 }, 'ease'), K(0.5, {}, 'ease'), K(0.75, { sm: 1.12 }, 'ease'), K(1, {}, 'ease')] } },
  { id: 'drift', label: 'Langsam heran', icon: '🎬', anim: { mode: 'stretch', keys: [K(0, {}, 'linear'), K(1, { sm: 1.15 }, 'linear')] } },
  { id: 'wiggle', label: 'Wackeln', icon: '〰', anim: { mode: 'start', keys: [K(0, {}), K(0.1, { dr: -8 }, 'ease'), K(0.2, { dr: 8 }, 'ease'), K(0.3, { dr: -5 }, 'ease'), K(0.4, { dr: 0 }, 'ease')] } },
];

// ───────────── Presets (Clip-Einstellungen) ─────────────
export const PRESET_GROUPS: { id: string; label: string; keys: (keyof Clip)[] }[] = [
  { id: 'color', label: 'Farbe & Look', keys: ['filter', 'filterIntensity', 'adjust', 'lut', 'lutIntensity', 'grade'] },
  { id: 'effect', label: 'Effekt', keys: ['effect', 'effectIntensity', 'effectSpeed'] },
  { id: 'motion', label: 'Bewegung', keys: ['keyframes', 'kenBurns', 'shake', 'transform'] },
  { id: 'transition', label: 'Übergang', keys: ['transitionIn'] },
  { id: 'sound', label: 'Klang', keys: ['audioFx', 'voiceFx'] },
  { id: 'speed', label: 'Tempo', keys: ['speed', 'speedCurve', 'reverse'] },
  { id: 'mask', label: 'Maske & Green Screen', keys: ['mask', 'chroma', 'cutout', 'flipX', 'flipY', 'blend', 'opacity'] },
  { id: 'text', label: 'Text-Stil', keys: ['text'] },
];
export interface Preset { groups: string[]; data: Partial<Clip>; duration: number }

/** Welche Gruppen hat dieser Clip überhaupt eingestellt? */
export function presetGroupsOf(c: Clip): string[] {
  return PRESET_GROUPS.filter((g) => g.keys.some((k) => c[k] !== undefined && !(k === 'filter' && c.filter === 'none') && !(k === 'speed' && c.speed === 1) && !(k === 'kenBurns' && c.kenBurns === 'none'))).map((g) => g.id);
}

export function presetFromClip(c: Clip, groups: string[]): Preset {
  const data: Record<string, unknown> = {};
  for (const g of PRESET_GROUPS) if (groups.includes(g.id)) for (const k of g.keys) if (c[k] !== undefined) data[k] = JSON.parse(JSON.stringify(c[k]));
  // Text: Inhalt und Wort-Zeiten gehören nicht zum Stil
  if (data.text) { const { content: _c, words: _w, ...style } = data.text as any; data.text = style; }
  return { groups, data: data as Partial<Clip>, duration: c.duration };
}

/** Preset auf einen Clip anwenden (nur passende Teile; Keyframes an die Cliplänge anpassen) */
export function applyPresetTo(c: Clip, p: Preset): Clip {
  const out: Clip = JSON.parse(JSON.stringify(c));
  const visual = c.track === 'video' || c.track === 'overlay' || c.track === 'adjust';
  for (const g of PRESET_GROUPS) {
    if (!p.groups.includes(g.id)) continue;
    if (g.id === 'text' && !c.text) continue;
    if (g.id !== 'text' && c.text && (g.id === 'color' || g.id === 'effect' || g.id === 'sound' || g.id === 'speed' || g.id === 'mask')) continue;
    if ((g.id === 'color' || g.id === 'effect' || g.id === 'mask') && !visual) continue;
    if (g.id === 'transition' && c.track !== 'video') continue;
    for (const k of g.keys) {
      // Nicht im Preset = im Quell-Clip nicht gesetzt → auch im Ziel zurücksetzen (genau dieser Look, nichts Altes übrig)
      if (!(k in p.data)) { if (g.id !== 'text') delete (out as any)[k]; continue; }
      const v = JSON.parse(JSON.stringify((p.data as any)[k]));
      if (k === 'keyframes' && Array.isArray(v) && p.duration > 0) (out as any)[k] = v.map((kf: Keyframe) => ({ ...kf, t: Math.min(c.duration, (kf.t / p.duration) * c.duration) }));
      else if (k === 'text') out.text = { ...out.text!, ...v };
      else (out as any)[k] = v;
    }
  }
  return out;
}

// ───────────── Vorlagen / Sequenzen ─────────────
export interface Sequence { clips: Clip[]; length: number; project?: Omit<ProjectData, 'clips'> }

/** Ausgewählte Clips (oder alle) als Sequenz: Zeiten relativ zum ersten Clip */
export function sequenceFrom(clips: Clip[], project?: ProjectData): Sequence {
  const t0 = Math.min(...clips.map((c) => c.start));
  const end = Math.max(...clips.map((c) => c.start + c.duration));
  const copy: Clip[] = JSON.parse(JSON.stringify(clips)).map((c: Clip) => ({ ...c, start: Math.round((c.start - t0) * 1000) / 1000 }));
  let proj: Sequence['project'];
  if (project) { const { clips: _c, ...rest } = JSON.parse(JSON.stringify(project)); proj = rest; }
  return { clips: copy, length: end - t0, project: proj };
}

/** Sequenz für das Einfügen vorbereiten: neue IDs, Gruppen neu verknüpft, Zeiten ab `at` */
export function instantiate(seq: Sequence, at: number): Clip[] {
  const groups = new Map<string, string>();
  return seq.clips.map((c) => {
    const n: Clip = JSON.parse(JSON.stringify(c));
    n.id = uid();
    n.start = at + c.start;
    if (c.group) { if (!groups.has(c.group)) groups.set(c.group, uid()); n.group = groups.get(c.group); }
    return n;
  });
}
