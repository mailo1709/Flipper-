// Farbseite: Datenmodell und reine Rechenfunktionen (für Shader-Uniforms, Kurven-Textur, Tests)
import type { ColorGrade, CurvePt, GradeWindow, Wheel } from '../types';

export const ZERO_WHEEL: Wheel = { x: 0, y: 0, l: 0 };

/** 8 Farbbereiche für „HSL je Farbe“ (Mitte in Grad) */
export const HSL_BANDS: { id: string; label: string; hue: number; color: string }[] = [
  { id: 'rot', label: 'Rot', hue: 0, color: '#ef4444' },
  { id: 'orange', label: 'Orange', hue: 30, color: '#f97316' },
  { id: 'gelb', label: 'Gelb', hue: 60, color: '#eab308' },
  { id: 'gruen', label: 'Grün', hue: 120, color: '#22c55e' },
  { id: 'cyan', label: 'Cyan', hue: 180, color: '#06b6d4' },
  { id: 'blau', label: 'Blau', hue: 225, color: '#3b82f6' },
  { id: 'lila', label: 'Lila', hue: 270, color: '#a855f7' },
  { id: 'magenta', label: 'Magenta', hue: 315, color: '#ec4899' },
];

export const WHEELS: { id: 'lift' | 'gamma' | 'gain' | 'offset'; label: string; hint: string; amount: number }[] = [
  { id: 'lift', label: 'Tiefen', hint: 'dunkle Bereiche', amount: 0.25 },
  { id: 'gamma', label: 'Mitten', hint: 'mittlere Helligkeit', amount: 0.35 },
  { id: 'gain', label: 'Lichter', hint: 'helle Bereiche', amount: 0.45 },
  { id: 'offset', label: 'Gesamt', hint: 'ganzes Bild', amount: 0.2 },
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Farbton (Grad) → reine Farbe (RGB 0..1) */
export function hueRgb(h: number): [number, number, number] {
  const k = (n: number) => (n + h / 60) % 6;
  const f = (n: number) => 1 - Math.max(0, Math.min(k(n), 4 - k(n), 1));
  return [f(5), f(3), f(1)];
}

/** Position im Farbrad → Farbverschiebung (RGB, Summe der Abweichung ≈ helligkeitsneutral) + Helligkeit */
export function wheelRgb(w: Wheel | undefined, amount: number): [number, number, number] {
  if (!w) return [0, 0, 0];
  const r = Math.min(1, Math.hypot(w.x, w.y));
  // Winkel: 0° = rechts = Rot, gegen den Uhrzeigersinn (y nach oben)
  const deg = ((Math.atan2(w.y, w.x) * 180) / Math.PI + 360) % 360;
  const c = hueRgb(deg);
  const l = luma(...c);
  return [0, 1, 2].map((i) => (c[i] - l) * r * amount + w.l * amount) as [number, number, number];
}

/** Punkt im Rad → angezeigte Farbe (für den Punkt-Rahmen) */
export function wheelColor(w: Wheel): string {
  const deg = ((Math.atan2(w.y, w.x) * 180) / Math.PI + 360) % 360;
  const [r, g, b] = hueRgb(deg);
  const s = Math.min(1, Math.hypot(w.x, w.y));
  const m = (v: number) => Math.round((1 - s + v * s) * 255);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

// ───────────── Kurven (monoton, Fritsch-Carlson) ─────────────
export const DEFAULT_CURVE: CurvePt[] = [[0, 0], [1, 1]];

export function sortCurve(pts: CurvePt[]): CurvePt[] {
  const s = [...pts].map(([x, y]) => [clamp(x, 0, 1), clamp(y, 0, 1)] as CurvePt).sort((a, b) => a[0] - b[0]);
  // gleiche x-Werte zusammenfassen
  return s.filter((p, i) => i === 0 || p[0] - s[i - 1][0] > 1e-4);
}

/** Liefert eine Funktion f(x) für die Kurve (monotone kubische Interpolation, keine Überschwinger) */
export function curveFn(points: CurvePt[] | undefined): (x: number) => number {
  const p = sortCurve(points?.length ? points : DEFAULT_CURVE);
  if (p.length === 1) return () => p[0][1];
  const n = p.length;
  const dx: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  const t: number[] = new Array(n);
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  return (x: number) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0;
    while (i < n - 2 && x > p[i + 1][0]) i++;
    const h = dx[i], u = (x - p[i][0]) / h;
    const u2 = u * u, u3 = u2 * u;
    const y = (2 * u3 - 3 * u2 + 1) * p[i][1] + (u3 - 2 * u2 + u) * h * t[i] + (-2 * u3 + 3 * u2) * p[i + 1][1] + (u3 - u2) * h * t[i + 1];
    return clamp(y, 0, 1);
  };
}

const isIdentity = (c?: CurvePt[]) => !c || c.length === 0 || (c.length === 2 && c[0][0] === 0 && c[0][1] === 0 && c[1][0] === 1 && c[1][1] === 1);
export function hasCurves(g?: ColorGrade) { const c = g?.curves; return !!c && !(isIdentity(c.m) && isIdentity(c.r) && isIdentity(c.g) && isIdentity(c.b)); }

/** 256×1-Textur: Kanal r/g/b = Farbkurve(Gesamtkurve(x)) */
export function bakeCurves(g: ColorGrade | undefined, size = 256): Uint8Array {
  const c = g?.curves ?? {};
  const M = curveFn(c.m), R = curveFn(c.r), G = curveFn(c.g), B = curveFn(c.b);
  const out = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const x = i / (size - 1), mx = M(x);
    out[i * 4] = Math.round(R(mx) * 255);
    out[i * 4 + 1] = Math.round(G(mx) * 255);
    out[i * 4 + 2] = Math.round(B(mx) * 255);
    out[i * 4 + 3] = 255;
  }
  return out;
}
export const curveKey = (g?: ColorGrade) => JSON.stringify(g?.curves ?? null);

// ───────────── HSL je Farbe ─────────────
/** Gewicht eines Farbtons h (Grad) für Bereich i (weiche Übergänge zu den Nachbarn, Summe = 1) */
export function bandWeight(h: number, i: number): number {
  const n = HSL_BANDS.length;
  const c = HSL_BANDS[i].hue;
  const prev = HSL_BANDS[(i + n - 1) % n].hue, next = HSL_BANDS[(i + 1) % n].hue;
  const d = ((h - c + 540) % 360) - 180; // −180..180
  const span = d >= 0 ? ((next - c + 360) % 360) : ((c - prev + 360) % 360);
  const u = Math.abs(d) / span;
  return u >= 1 ? 0 : 1 - u;
}

/** Werte für Shader: 8 × [Farbton-Verschiebung (Grad), Sättigung (Faktor−1), Helligkeit (−1..1)] */
export function hslUniform(g?: ColorGrade): Float32Array {
  const out = new Float32Array(HSL_BANDS.length * 3);
  g?.hsl?.forEach((v, i) => { if (v && i < HSL_BANDS.length) { out[i * 3] = (v[0] ?? 0) * 30; out[i * 3 + 1] = v[1] ?? 0; out[i * 3 + 2] = v[2] ?? 0; } });
  return out;
}

// ───────────── Qualifier (Farbe auswählen) ─────────────
export const DEFAULT_QUAL: NonNullable<ColorGrade['qual']> = {
  on: true, hue: 200, width: 40, sat: [0.15, 1], lum: [0.1, 0.95], soft: 0.3, invert: false, show: false,
  dHue: 0, dSat: 0, dLum: 0,
};

/** Auswahl-Stärke (0..1) für eine Farbe – gleiche Formel wie im Shader */
export function qualMatte(q: NonNullable<ColorGrade['qual']>, h: number, s: number, l: number): number {
  const soft = Math.max(0.001, q.soft);
  const dh = Math.abs(((h - q.hue + 540) % 360) - 180);
  const hw = q.width / 2;
  const kh = 1 - smooth(hw, hw + soft * 60 + 0.001, dh);
  const ks = smooth(q.sat[0] - soft * 0.2, q.sat[0], s) * (1 - smooth(q.sat[1], q.sat[1] + soft * 0.2 + 0.001, s));
  const kl = smooth(q.lum[0] - soft * 0.2, q.lum[0], l) * (1 - smooth(q.lum[1], q.lum[1] + soft * 0.2 + 0.001, l));
  const k = kh * ks * kl;
  return q.invert ? 1 - k : k;
}
function smooth(a: number, b: number, x: number) { if (a === b) return x < a ? 0 : 1; const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

/** RGB (0..1) → [Farbton Grad, Sättigung, Helligkeit] (HSL) */
export function rgbHsl(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1) + 1e-6);
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, Math.min(1, s), l];
}

/** Ist die Farbkorrektur wirkungslos? (dann im Shader überspringen) */
export function isNeutralGrade(g?: ColorGrade): boolean {
  if (!g) return true;
  const w = (x?: Wheel) => !x || (x.x === 0 && x.y === 0 && x.l === 0);
  return w(g.lift) && w(g.gamma) && w(g.gain) && w(g.offset) && !hasCurves(g)
    && !(g.hsl?.some((v) => v && v.some((x) => x)))
    && !g.qual?.on && !g.tint && !g.vibrance && !g.shadows && !g.highlights && !g.whites && !g.blacks && !g.hue && !g.sharpen;
}

/** Alles, was „Farbe kopieren“ überträgt */
export const COLOR_KEYS = ['filter', 'filterIntensity', 'adjust', 'lut', 'lutIntensity', 'lut2', 'lut2Intensity', 'grade'] as const;

// ───────────── Bereich (Power Window) ─────────────
export const MAX_WIN_PTS = 12;
export function defaultWindow(shape: GradeWindow['shape'], aspect: number): GradeWindow {
  // Kreis/Quadrat sollen im Bild rund/quadratisch aussehen: Höhe = Breite × Seitenverhältnis
  const w = 0.5, h = Math.min(0.9, 0.5 * aspect);
  const base: GradeWindow = { shape, x: 0.5, y: 0.5, w, h: shape === 'linear' ? 0.3 : h, rot: 0, feather: 0.3, invert: false };
  if (shape === 'free') base.pts = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return [+(Math.cos(a) * w * 0.5).toFixed(3), +(Math.sin(a) * h * 0.5).toFixed(3)] as [number, number]; });
  return base;
}
/** Mitte zur Zeit t (Sekunden ab Clip-Start): verfolgter Pfad linear verbunden, sonst fest */
export function windowAt(w: GradeWindow, t: number): GradeWindow {
  const p = w.path;
  if (!p?.length) return w;
  if (t <= p[0].t) return { ...w, x: p[0].x, y: p[0].y };
  const last = p[p.length - 1];
  if (t >= last.t) return { ...w, x: last.x, y: last.y };
  let i = 1;
  while (i < p.length && p[i].t < t) i++;
  const a = p[i - 1], b = p[i], k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return { ...w, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}
export const gradeAt = (g: ColorGrade | undefined, t: number): ColorGrade | undefined => (g?.window?.path?.length ? { ...g, window: windowAt(g.window, t) } : g);

/** Gewicht des Bereichs an einer Bildstelle (gleiche Formel wie im Shader; für Tests und die Pipette) */
export function windowWeight(w: GradeWindow, qx: number, qy: number, aspect: number): number {
  const r = (-w.rot * Math.PI) / 180;
  let mx = (qx - w.x) * aspect, my = qy - w.y;
  [mx, my] = [mx * Math.cos(r) - my * Math.sin(r), mx * Math.sin(r) + my * Math.cos(r)];
  const f = Math.max(0.001, w.feather * 0.5);
  let d: number;
  if (w.shape === 'circle') d = Math.hypot(mx / (w.w * aspect * 0.5), my / (w.h * 0.5)) - 1;
  else if (w.shape === 'rect') d = Math.max(Math.abs(mx) / (w.w * aspect * 0.5), Math.abs(my) / (w.h * 0.5)) - 1;
  else if (w.shape === 'linear') d = my / (w.h * 0.5);
  else d = polyDist((w.pts ?? []).map(([px, py]) => [px * aspect, py] as [number, number]), mx, my) / Math.max(0.05, Math.min(w.w * aspect, w.h) * 0.5);
  const sm = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const a = 1 - sm(-f, f, d);
  return w.invert ? 1 - a : a;
}
/** Vorzeichenbehafteter Abstand zum Polygon (innen negativ) */
export function polyDist(pts: [number, number][], x: number, y: number): number {
  const n = pts.length;
  if (n < 3) return 1;
  let d = Infinity, s = 1;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
    const k = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(wx - ex * k, wy - ey * k));
    const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * d;
}
