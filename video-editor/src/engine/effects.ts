import type { KenBurnsPreset, TransitionType, TextAnim } from '../types';

// ───────────── Übergänge (WebGL-Shader, siehe shaders.ts) ─────────────
export const TRANSITIONS: { type: TransitionType; label: string; icon: string }[] = [
  { type: 'crossfade', label: 'Überblendung', icon: '◐' },
  { type: 'fadeblack', label: 'Schwarzblende', icon: '●' },
  { type: 'flashwhite', label: 'Weißblitz', icon: '✦' },
  { type: 'wipeleft', label: 'Wischen ←', icon: '⇠' },
  { type: 'wiperight', label: 'Wischen →', icon: '⇢' },
  { type: 'wipeup', label: 'Wischen ↑', icon: '⇡' },
  { type: 'wipedown', label: 'Wischen ↓', icon: '⇣' },
  { type: 'slideleft', label: 'Slide ←', icon: '⟵' },
  { type: 'slideright', label: 'Slide →', icon: '⟶' },
  { type: 'slideup', label: 'Slide ↑', icon: '⤒' },
  { type: 'slidedown', label: 'Slide ↓', icon: '⤓' },
  { type: 'zoomin', label: 'Zoom rein', icon: '⊕' },
  { type: 'zoomout', label: 'Zoom raus', icon: '⊖' },
  { type: 'glitch', label: 'Glitch', icon: '▚' },
  { type: 'blur', label: 'Unschärfe', icon: '◌' },
  { type: 'circle', label: 'Kreis', icon: '◯' },
  { type: 'pixelate', label: 'Pixel', icon: '▦' },
  { type: 'spin', label: 'Dreh-Zoom', icon: '↻' },
  { type: 'clock', label: 'Uhr', icon: '◴' },
  { type: 'blinds', label: 'Jalousie', icon: '☰' },
  { type: 'checker', label: 'Schachbrett', icon: '▞' },
  { type: 'dissolve', label: 'Auflösen', icon: '░' },
  { type: 'ripple', label: 'Welle', icon: '≋' },
  { type: 'doorway', label: 'Tür', icon: '🚪' },
  { type: 'squeeze', label: 'Quetschen', icon: '⇔' },
  { type: 'filmburn', label: 'Filmbrand', icon: '🔥' },
  { type: 'swirl', label: 'Strudel', icon: '🌀' },
  { type: 'zoomblur', label: 'Zoom-Unschärfe', icon: '◎' },
  { type: 'rgbsplit', label: 'RGB-Split', icon: '▤' },
  { type: 'diamond', label: 'Raute', icon: '◇' },
  { type: 'barn', label: 'Scheunentor', icon: '⫴' },
  { type: 'flashblack', label: 'Schwarzblitz', icon: '◼' },
];
export const TRANSITION_INDEX: Record<TransitionType, number> = Object.fromEntries(
  TRANSITIONS.map((t, i) => [t.type, i]),
) as any;

// ───────────── Farbfilter ─────────────
export interface FilterParams {
  exposure: number; contrast: number; saturation: number; temperature: number;
  tint: [number, number, number]; fade: number; vignette: number; grain: number; mono: number;
  shadows: [number, number, number]; highlights: [number, number, number];
}
export const NEUTRAL: FilterParams = {
  exposure: 0, contrast: 1, saturation: 1, temperature: 0, tint: [1, 1, 1], fade: 0, vignette: 0, grain: 0, mono: 0,
  shadows: [0, 0, 0], highlights: [0, 0, 0],
};
const P = (p: Partial<FilterParams>): FilterParams => ({ ...NEUTRAL, ...p });

export const FILTERS: { id: string; label: string; params: FilterParams; swatch: string }[] = [
  { id: 'none', label: 'Original', params: NEUTRAL, swatch: '#64748b' },
  { id: 'vivid', label: 'Lebendig', params: P({ contrast: 1.15, saturation: 1.4, exposure: 0.03 }), swatch: '#ef4444' },
  { id: 'warm', label: 'Warm', params: P({ temperature: 0.12, saturation: 1.1, tint: [1.04, 1, 0.94] }), swatch: '#f59e0b' },
  { id: 'cool', label: 'Kühl', params: P({ temperature: -0.12, tint: [0.95, 1, 1.06] }), swatch: '#38bdf8' },
  { id: 'cinematic', label: 'Kino', params: P({ contrast: 1.12, saturation: 0.9, shadows: [-0.04, 0.02, 0.06], highlights: [0.06, 0.02, -0.04], vignette: 0.25 }), swatch: '#0d9488' },
  { id: 'noir', label: 'Noir', params: P({ mono: 1, contrast: 1.35, vignette: 0.45, grain: 0.05 }), swatch: '#e5e7eb' },
  { id: 'vintage', label: 'Vintage', params: P({ mono: 0.5, tint: [1.08, 0.97, 0.82], fade: 0.08, vignette: 0.3, grain: 0.07, contrast: 0.95 }), swatch: '#b45309' },
  { id: 'matte', label: 'Matt', params: P({ fade: 0.12, contrast: 0.88, saturation: 0.85 }), swatch: '#a8a29e' },
  { id: 'horror', label: 'Horror', params: P({ saturation: 0.35, tint: [0.9, 1.04, 0.9], contrast: 1.3, exposure: -0.1, vignette: 0.65, grain: 0.09 }), swatch: '#365314' },
  { id: 'dream', label: 'Traum', params: P({ exposure: 0.08, saturation: 1.1, fade: 0.06, tint: [1.05, 0.97, 1.05], contrast: 0.92 }), swatch: '#f0abfc' },
  { id: 'drama', label: 'Drama', params: P({ contrast: 1.45, saturation: 0.8, vignette: 0.5, exposure: -0.03 }), swatch: '#7f1d1d' },
  { id: 'sunset', label: 'Abendrot', params: P({ temperature: 0.2, tint: [1.1, 0.95, 0.88], saturation: 1.15 }), swatch: '#fb7185' },
  { id: 'night', label: 'Nacht', params: P({ exposure: -0.15, tint: [0.85, 0.95, 1.15], saturation: 0.7, vignette: 0.4 }), swatch: '#1e3a8a' },
  { id: 'teal', label: 'Teal & Orange', params: P({ contrast: 1.15, saturation: 1.1, shadows: [-0.06, 0.03, 0.08], highlights: [0.08, 0.03, -0.06] }), swatch: '#14b8a6' },
  { id: 'golden', label: 'Goldene Stunde', params: P({ temperature: 0.16, tint: [1.08, 1, 0.85], exposure: 0.05, fade: 0.04 }), swatch: '#fbbf24' },
  { id: 'arctic', label: 'Arktis', params: P({ temperature: -0.2, saturation: 0.7, exposure: 0.08, tint: [0.92, 1, 1.1] }), swatch: '#bae6fd' },
  { id: 'retro80', label: '80er', params: P({ tint: [1.1, 0.9, 1.12], saturation: 1.3, contrast: 1.1, fade: 0.06, grain: 0.04 }), swatch: '#e879f9' },
  { id: 'bleach', label: 'Bleach', params: P({ saturation: 0.45, contrast: 1.4, exposure: 0.02 }), swatch: '#9ca3af' },
  { id: 'sepia', label: 'Sepia', params: P({ mono: 1, tint: [1.12, 0.98, 0.78], fade: 0.05 }), swatch: '#a16207' },
  { id: 'mono', label: 'S/W weich', params: P({ mono: 1, contrast: 0.95, fade: 0.06 }), swatch: '#d4d4d8' },
  { id: 'pastel', label: 'Pastell', params: P({ saturation: 0.75, exposure: 0.1, fade: 0.1, tint: [1.04, 1, 1.04] }), swatch: '#fbcfe8' },
  { id: 'moody', label: 'Düster', params: P({ exposure: -0.12, saturation: 0.75, tint: [0.92, 1.02, 0.96], contrast: 1.15, vignette: 0.45 }), swatch: '#14532d' },
  { id: 'cyber', label: 'Cyberpunk', params: P({ tint: [1.05, 0.85, 1.2], saturation: 1.35, contrast: 1.2, shadows: [0, -0.02, 0.08], highlights: [0.08, 0, 0.05] }), swatch: '#a855f7' },
];

export function filterParams(id: string | undefined, intensity = 1): FilterParams {
  const f = FILTERS.find((x) => x.id === id)?.params ?? NEUTRAL;
  if (intensity >= 0.999) return f;
  const m = (a: number, b: number) => a + (b - a) * intensity;
  const m3 = (a: number[], b: number[]) => [m(a[0], b[0]), m(a[1], b[1]), m(a[2], b[2])] as [number, number, number];
  return {
    exposure: m(0, f.exposure), contrast: m(1, f.contrast), saturation: m(1, f.saturation), temperature: m(0, f.temperature),
    tint: m3([1, 1, 1], f.tint), fade: m(0, f.fade), vignette: m(0, f.vignette), grain: m(0, f.grain), mono: m(0, f.mono),
    shadows: m3([0, 0, 0], f.shadows), highlights: m3([0, 0, 0], f.highlights),
  };
}

// ───────────── Ken Burns ─────────────
export const KENBURNS: { id: KenBurnsPreset; label: string }[] = [
  { id: 'none', label: 'Aus' },
  { id: 'zoomin', label: 'Zoom rein' },
  { id: 'zoomout', label: 'Zoom raus' },
  { id: 'panleft', label: 'Schwenk ←' },
  { id: 'panright', label: 'Schwenk →' },
  { id: 'panup', label: 'Schwenk ↑' },
  { id: 'pandown', label: 'Schwenk ↓' },
  { id: 'zoominleft', label: 'Zoom + ←' },
  { id: 'zoominright', label: 'Zoom + →' },
];

/** Zoom/Versatz für Ken-Burns-Fortschritt p (0..1) */
export function kenBurns(preset: KenBurnsPreset | undefined, p: number): { zoom: number; ox: number; oy: number } {
  const e = p; // linear wirkt bei Ken Burns am ruhigsten
  const lerp = (a: number, b: number) => a + (b - a) * e;
  switch (preset) {
    case 'zoomin': return { zoom: lerp(1, 1.25), ox: 0, oy: 0 };
    case 'zoomout': return { zoom: lerp(1.25, 1), ox: 0, oy: 0 };
    case 'panleft': return { zoom: 1.2, ox: lerp(0.07, -0.07), oy: 0 };
    case 'panright': return { zoom: 1.2, ox: lerp(-0.07, 0.07), oy: 0 };
    case 'panup': return { zoom: 1.2, ox: 0, oy: lerp(0.07, -0.07) };
    case 'pandown': return { zoom: 1.2, ox: 0, oy: lerp(-0.07, 0.07) };
    case 'zoominleft': return { zoom: lerp(1.05, 1.3), ox: lerp(0.04, -0.05), oy: 0 };
    case 'zoominright': return { zoom: lerp(1.05, 1.3), ox: lerp(-0.04, 0.05), oy: 0 };
    default: return { zoom: 1, ox: 0, oy: 0 };
  }
}

/** Wackel-Effekt: deterministisches Rauschen (identisch in Vorschau und Export) */
export function shake(intensity: number, t: number): { ox: number; oy: number; zoom: number } {
  if (!intensity) return { ox: 0, oy: 0, zoom: 1 };
  const n = (s: number) => Math.sin(t * s) * 0.5 + Math.sin(t * s * 2.3 + 1.7) * 0.3 + Math.sin(t * s * 5.1 + 0.3) * 0.2;
  const a = 0.025 * intensity;
  return { ox: n(13.7) * a, oy: n(11.3) * a, zoom: 1 + 0.06 * intensity };
}

// ───────────── Text-Animationen ─────────────
export const TEXT_ANIMS: { id: TextAnim; label: string }[] = [
  { id: 'none', label: 'Keine' },
  { id: 'fade', label: 'Blende' },
  { id: 'pop', label: 'Pop' },
  { id: 'slideup', label: 'Von unten' },
  { id: 'slidedown', label: 'Von oben' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'typewriter', label: 'Schreibmaschine' },
  { id: 'blur', label: 'Weich' },
];

export interface AnimState { opacity: number; scale: number; dx: number; dy: number; chars: number /* 0..1 */ }

function animAt(a: TextAnim, p: number): AnimState {
  // p: 0 = unsichtbar, 1 = vollständig da
  const s: AnimState = { opacity: 1, scale: 1, dx: 0, dy: 0, chars: 1 };
  const e = 1 - Math.pow(1 - p, 3);
  switch (a) {
    case 'fade': s.opacity = p; break;
    case 'pop': {
      s.opacity = Math.min(1, p * 2.5);
      // Überschwinger
      const c1 = 1.70158, c3 = c1 + 1;
      s.scale = 0.5 + 0.5 * (1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2));
      break;
    }
    case 'slideup': s.opacity = p; s.dy = (1 - e) * 0.06; break;
    case 'slidedown': s.opacity = p; s.dy = -(1 - e) * 0.06; break;
    case 'zoom': s.opacity = p; s.scale = 1.6 - 0.6 * e; break;
    case 'typewriter': s.chars = p; break;
    case 'blur': s.opacity = e; s.scale = 1.12 - 0.12 * e; break;
  }
  return s;
}

export function textAnimState(animIn: TextAnim, animOut: TextAnim, dur: number, local: number, total: number): AnimState {
  const d = Math.max(0.05, Math.min(dur, total / 2));
  if (local < d && animIn !== 'none') return animAt(animIn, local / d);
  if (local > total - d && animOut !== 'none') return animAt(animOut, (total - local) / d);
  return { opacity: 1, scale: 1, dx: 0, dy: 0, chars: 1 };
}

// ───────────── Video-Effekte (Shader, siehe shaders.ts EFFECT-Block) ─────────────
export const EFFECTS: { id: string; label: string; icon: string }[] = [
  { id: 'none', label: 'Keiner', icon: '✕' },
  { id: 'vhs', label: 'VHS', icon: '📼' },
  { id: 'rgbsplit', label: 'RGB-Split', icon: '▤' },
  { id: 'glitch', label: 'Glitch', icon: '▚' },
  { id: 'scanlines', label: 'Scanlines', icon: '☰' },
  { id: 'grain', label: 'Filmkorn', icon: '░' },
  { id: 'vignette', label: 'Vignette', icon: '◉' },
  { id: 'blur', label: 'Weich', icon: '◌' },
  { id: 'pixelate', label: 'Pixel', icon: '▦' },
  { id: 'mirrorx', label: 'Spiegel ↔', icon: '⇋' },
  { id: 'mirrory', label: 'Spiegel ↕', icon: '⇵' },
  { id: 'kaleido', label: 'Kaleidoskop', icon: '❋' },
  { id: 'invert', label: 'Negativ', icon: '◑' },
  { id: 'posterize', label: 'Poster', icon: '▧' },
  { id: 'sketch', label: 'Skizze', icon: '✎' },
  { id: 'emboss', label: 'Relief', icon: '▱' },
  { id: 'zoompulse', label: 'Zoom-Puls', icon: '⊕' },
  { id: 'heartbeat', label: 'Herzschlag', icon: '💓' },
  { id: 'flash', label: 'Blitze', icon: '⚡' },
  { id: 'strobe', label: 'Stroboskop', icon: '✴' },
  { id: 'wave', label: 'Welle', icon: '≋' },
  { id: 'fisheye', label: 'Fischauge', icon: '◕' },
  { id: 'swirl', label: 'Strudel', icon: '🌀' },
  { id: 'rain', label: 'Regen', icon: '🌧' },
  { id: 'snow', label: 'Schnee', icon: '❄' },
  { id: 'lightleak', label: 'Lichtleck', icon: '🌅' },
  { id: 'oldfilm', label: 'Alter Film', icon: '🎞' },
  { id: 'nightvision', label: 'Nachtsicht', icon: '🟢' },
  { id: 'thermal', label: 'Wärmebild', icon: '🌡' },
  { id: 'duotone', label: 'Duoton', icon: '◐' },
  { id: 'halftone', label: 'Raster', icon: '⠿' },
  { id: 'chromatic', label: 'Farbsaum', icon: '◍' },
  { id: 'split3', label: '3-fach', icon: '⫼' },
];
export const EFFECT_INDEX: Record<string, number> = Object.fromEntries(EFFECTS.map((e, i) => [e.id, i]));
