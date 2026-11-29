// Reine Audio-DSP-Funktionen (Float32Array, Mono) – testbar ohne Browser
export const dbToGain = (db: number) => Math.pow(10, db / 20);

export function rms(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length));
}
export function peak(x: Float32Array): number {
  let p = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v; }
  return p;
}

/**
 * Lautheit angleichen: Ziel-RMS (nur „aktive“ Passagen, Stille zählt nicht mit), Spitzen ≤ −1 dBFS.
 * −18 dBFS RMS entspricht für Sprache ungefähr −16 LUFS (TikTok-tauglich).
 */
export function normalize(chs: Float32Array[], targetDb = -18, ceilingDb = -1): number {
  const win = 2048;
  let sum = 0, n = 0, pk = 0;
  for (const x of chs) {
    for (let o = 0; o < x.length; o += win) {
      let s = 0;
      const e = Math.min(x.length, o + win);
      for (let i = o; i < e; i++) { s += x[i] * x[i]; const v = Math.abs(x[i]); if (v > pk) pk = v; }
      const r = Math.sqrt(s / (e - o));
      if (r > 0.005) { sum += s; n += e - o; } // nur hörbare Abschnitte
    }
  }
  if (!n || !pk) return 1;
  const cur = Math.sqrt(sum / n);
  let g = dbToGain(targetDb) / cur;
  g = Math.min(g, dbToGain(ceilingDb) / pk, 30);
  for (const x of chs) for (let i = 0; i < x.length; i++) x[i] *= g;
  return g;
}

/** Noise-Gate/Expander: leise Passagen (Rauschen zwischen Wörtern) absenken, weich geregelt */
export function noiseGate(x: Float32Array, sampleRate: number, opts: { thresholdDb?: number; floorDb?: number; attack?: number; release?: number } = {}) {
  const thr = opts.thresholdDb ?? estimateNoiseFloorDb(x, sampleRate) + 8;
  const floor = dbToGain(opts.floorDb ?? -24);
  const att = Math.exp(-1 / ((opts.attack ?? 0.005) * sampleRate));
  const rel = Math.exp(-1 / ((opts.release ?? 0.12) * sampleRate));
  const thrLin = dbToGain(thr);
  let env = 0, g = floor;
  for (let i = 0; i < x.length; i++) {
    const v = Math.abs(x[i]);
    env = v > env ? v + (env - v) * att : v + (env - v) * rel;
    const target = env > thrLin ? 1 : floor;
    g = target > g ? target + (g - target) * att : target + (g - target) * rel;
    x[i] *= g;
  }
}

/** Grundrauschen schätzen: 10-%-Quantil der Block-RMS-Werte */
export function estimateNoiseFloorDb(x: Float32Array, sampleRate: number): number {
  const win = Math.round(sampleRate * 0.02);
  const vals: number[] = [];
  for (let o = 0; o + win <= x.length; o += win) {
    let s = 0;
    for (let i = o; i < o + win; i++) s += x[i] * x[i];
    vals.push(Math.sqrt(s / win));
  }
  if (!vals.length) return -60;
  vals.sort((a, b) => a - b);
  return 20 * Math.log10(Math.max(1e-6, vals[Math.floor(vals.length * 0.1)]));
}

/**
 * Tonhöhe ändern ohne Tempoänderung: Zeitdehnung (OLA mit Hann-Fenster) + Resampling.
 * ratio > 1 = höher, < 1 = tiefer. Gut genug für Stimm-Effekte.
 */
export function pitchShift(x: Float32Array, ratio: number, frame = 2048): Float32Array {
  if (Math.abs(ratio - 1) < 1e-3) return x.slice();
  // 1) Zeitdehnung um Faktor `ratio` (länger bei höherer Stimme)
  const hopOut = frame / 4;
  const hopIn = hopOut / ratio;
  const outLen = Math.ceil(x.length * ratio) + frame;
  const y = new Float32Array(outLen);
  const norm = new Float32Array(outLen);
  const win = new Float32Array(frame);
  for (let i = 0; i < frame; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frame - 1));
  for (let k = 0; ; k++) {
    const inPos = Math.round(k * hopIn);
    const outPos = k * hopOut;
    if (inPos + frame > x.length || outPos + frame > outLen) break;
    for (let i = 0; i < frame; i++) { y[outPos + i] += x[inPos + i] * win[i]; norm[outPos + i] += win[i]; }
  }
  for (let i = 0; i < outLen; i++) if (norm[i] > 1e-3) y[i] /= norm[i];
  // 2) Zurück auf die Originallänge resamplen → Tonhöhe × ratio
  const out = new Float32Array(x.length);
  for (let i = 0; i < out.length; i++) {
    const p = i * ratio;
    const j = Math.floor(p), f = p - j;
    out[i] = (y[j] ?? 0) * (1 - f) + (y[j + 1] ?? 0) * f;
  }
  return out;
}

/** Künstlicher Hall-Impuls (abklingendes Rauschen, stereo) */
export function makeImpulse(sampleRate: number, seconds = 1.8, decay = 3): [Float32Array, Float32Array] {
  const n = Math.round(sampleRate * seconds);
  const l = new Float32Array(n), r = new Float32Array(n);
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  for (let i = 0; i < n; i++) { const e = Math.pow(1 - i / n, decay); l[i] = rnd() * e; r[i] = rnd() * e; }
  return [l, r];
}

/** Weiche Sättigung (Radio/Telefon-Klang) */
export function saturate(x: Float32Array, drive = 2.5) {
  const k = Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / k;
}

/** Nulldurchgänge zählen (für Tests der Tonhöhe) */
export function zeroCrossings(x: Float32Array, from = 0, to = x.length): number {
  let n = 0;
  for (let i = from + 1; i < to; i++) if ((x[i - 1] < 0) !== (x[i] < 0)) n++;
  return n;
}
