// Messwerte für die KI-Regie – rein rechnerisch (testbar)
import { speechSegments } from '../library/ai/analysis';

/** Schärfe, Helligkeit, Farbigkeit eines kleinen RGBA-Bildes (alles 0..1) */
export function frameStats(px: Uint8ClampedArray, w: number, h: number): { sharp: number; bright: number; color: number } {
  const n = w * h;
  const L = new Float32Array(n);
  let sum = 0, sat = 0;
  for (let i = 0, p = 0; p < n; i += 4, p++) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    L[p] = l; sum += l;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx ? (mx - mn) / mx : 0;
  }
  // Schärfe: Varianz des Laplace-Filters (Kanten), weich auf 0..1 abgebildet
  let lv = 0, lm = 0, cnt = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w];
    lm += v; lv += v * v; cnt++;
  }
  const varL = cnt ? lv / cnt - (lm / cnt) ** 2 : 0;
  return { sharp: varL / (varL + 300), bright: sum / n / 255, color: Math.min(1, (sat / n) * 1.6) };
}

/**
 * Abschnitte mit Sprache (nicht nur „irgendein Ton“): Sprache schwankt stark in der Lautstärke
 * (Silben, kurze Pausen), Wind/Meer/Motor sind gleichmäßig. Gibt Sekunden-Abschnitte zurück.
 */
export function speechLike(x: Float32Array, sr: number): [number, number][] {
  const segs = speechSegments(x, sr, { thresholdDb: -30, minSilence: 0.35, pad: 0.12, minSpeech: 0.3 });
  const hop = Math.round(sr * 0.02);
  return segs.filter(([s, e]) => {
    if (e - s < 0.5) return false;
    const a = Math.floor((s * sr) / hop), b = Math.floor((e * sr) / hop);
    const r: number[] = [];
    for (let f = a; f < b; f++) { let q = 0; for (let i = f * hop, z = Math.min(x.length, i + hop); i < z; i++) q += x[i] * x[i]; r.push(Math.sqrt(q / hop)); }
    const m = r.reduce((p, v) => p + v, 0) / (r.length || 1);
    const sd = Math.sqrt(r.reduce((p, v) => p + (v - m) ** 2, 0) / (r.length || 1));
    return m > 1e-4 && sd / m > 0.55; // starke Schwankung = Silben
  }).map(([s, e]) => [+s.toFixed(2), +e.toFixed(2)] as [number, number]);
}
