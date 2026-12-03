// Kleiner Synthesizer ohne Browser-APIs (reine Rechnung, testbar): Oszillatoren, Rauschen, Filter, Hüllkurven, Hall.
export const SR = 44100;

export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed >>> 0) || 1; }
  next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x >>> 0; return this.s / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  pick<T>(l: readonly T[]): T { return l[Math.floor(this.next() * l.length)]; }
}

export interface Stereo { L: Float32Array; R: Float32Array }
export const stereo = (sec: number, sr = SR): Stereo => ({ L: new Float32Array(Math.ceil(sec * sr)), R: new Float32Array(Math.ceil(sec * sr)) });

export type Wave = 'sine' | 'saw' | 'square' | 'tri';
/** Ein Oszillator-Schritt (Phase 0..1) */
export function osc(w: Wave, ph: number): number {
  const p = ph - Math.floor(ph);
  switch (w) {
    case 'sine': return Math.sin(2 * Math.PI * p);
    case 'saw': return 2 * p - 1;
    case 'square': return p < 0.5 ? 1 : -1;
    default: return 1 - 4 * Math.abs(p - 0.5);
  }
}

/** Biquad-Filter (RBJ) – Tiefpass, Hochpass, Bandpass; Frequenz darf sich pro Sample ändern */
export class Biquad {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private lastF = -1;
  constructor(private type: 'lp' | 'hp' | 'bp', private q = 0.707, private sr = SR) {}
  set(f: number) {
    if (Math.abs(f - this.lastF) < 0.5) return;
    this.lastF = f;
    const w = (2 * Math.PI * Math.min(f, this.sr * 0.45)) / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * this.q);
    let b0, b1, b2;
    if (this.type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
    else if (this.type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - al) / a0;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** Hüllkurve: Anstieg, Abklingen (exponentiell) */
export function env(t: number, attack: number, decay: number, curve = 4): number {
  if (t < 0) return 0;
  if (t < attack) return t / Math.max(1e-6, attack);
  const u = (t - attack) / Math.max(1e-6, decay);
  return u >= 1 ? 0 : Math.pow(1 - u, curve * 0.5) * Math.exp(-u * curve * 0.5);
}
/** ADSR für Töne mit Länge */
export function adsr(t: number, len: number, a: number, d: number, s: number, r: number): number {
  if (t < 0) return 0;
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < len) return s;
  const u = (t - len) / r;
  return u >= 1 ? 0 : s * (1 - u);
}

export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Einfacher Hall (Schroeder: 4 Kämme + 2 Allpässe), Mischung `mix` */
export function reverb(s: Stereo, mix = 0.25, size = 1, sr = SR) {
  const combs = [1557, 1617, 1491, 1422].map((n) => Math.round(n * size * (sr / 44100)));
  const alls = [225, 556].map((n) => Math.round(n * (sr / 44100)));
  for (const [ch, spread] of [[s.L, 0], [s.R, 23]] as const) {
    const n = ch.length;
    const wet = new Float32Array(n);
    for (const d0 of combs) {
      const d = d0 + spread, buf = new Float32Array(d);
      let i = 0, lp = 0;
      for (let k = 0; k < n; k++) {
        const y = buf[i];
        lp = y * 0.8 + lp * 0.2;
        buf[i] = ch[k] + lp * 0.82;
        wet[k] += y;
        i = (i + 1) % d;
      }
    }
    for (const d of alls) {
      const buf = new Float32Array(d);
      let i = 0;
      for (let k = 0; k < n; k++) { const b = buf[i]; const y = -wet[k] + b; buf[i] = wet[k] + b * 0.5; wet[k] = y; i = (i + 1) % d; }
    }
    for (let k = 0; k < n; k++) ch[k] = ch[k] * (1 - mix * 0.5) + wet[k] * mix * 0.25;
  }
}

/** Auf Spitzenpegel normalisieren und weich begrenzen; kurze Ein-/Ausblendung gegen Knackser */
export function finish(s: Stereo, peak = 0.89, sr = SR) {
  let m = 1e-9;
  for (const ch of [s.L, s.R]) for (let i = 0; i < ch.length; i++) m = Math.max(m, Math.abs(ch[i]));
  const g = peak / m;
  const fade = Math.min(Math.floor(sr * 0.004), s.L.length >> 2);
  for (const ch of [s.L, s.R]) {
    for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * g * 1.1) / Math.tanh(1.1);
    for (let i = 0; i < fade; i++) { ch[i] *= i / fade; ch[ch.length - 1 - i] *= i / fade; }
  }
  return s;
}

/** Ende kürzen, wo nur noch Stille ist (min. `minSec`) */
export function trimSilence(s: Stereo, minSec = 0.1, sr = SR): Stereo {
  let end = s.L.length - 1;
  while (end > minSec * sr && Math.abs(s.L[end]) < 1e-3 && Math.abs(s.R[end]) < 1e-3) end--;
  const n = Math.min(s.L.length, end + Math.floor(sr * 0.02));
  return { L: s.L.slice(0, n), R: s.R.slice(0, n) };
}

/** 16-Bit-WAV */
export function encodeWav(s: Stereo, sr = SR): Blob {
  const n = s.L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    v.setInt16(o, Math.max(-1, Math.min(1, s.L[i])) * 32767, true);
    v.setInt16(o + 2, Math.max(-1, Math.min(1, s.R[i])) * 32767, true);
    o += 4;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** Grobe Wellenform (für die Mediathek-Anzeige) */
export function peaksOf(s: Stereo, n = 200): number[] {
  const step = Math.max(1, Math.floor(s.L.length / n));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let k = i * step; k < Math.min(s.L.length, (i + 1) * step); k++) m = Math.max(m, Math.abs(s.L[k]), Math.abs(s.R[k]));
    out.push(Math.round(m * 100) / 100);
  }
  return out;
}
