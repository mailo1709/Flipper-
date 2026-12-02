// Messanzeigen: Wellenform, RGB-Parade, Vektorskop, Histogramm (reine Rechnung → RGBA-Bild)
import type { ScopeKind } from './colorStore';

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Zählt Treffer in einem Raster und färbt sie (je mehr Pixel, desto heller) */
function paint(acc: Float32Array[], tint: [number, number, number][], W: number, H: number, gain: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < acc.length; k++) {
      const v = acc[k][i];
      if (!v) continue;
      const a = Math.min(1, Math.sqrt(v * gain));
      r += tint[k][0] * a; g += tint[k][1] * a; b += tint[k][2] * a;
    }
    out[i * 4] = r * 255; out[i * 4 + 1] = g * 255; out[i * 4 + 2] = b * 255; out[i * 4 + 3] = 255;
  }
  return out;
}

export function scopeImage(kind: ScopeKind, px: Uint8Array, w: number, h: number, W: number, H: number): Uint8ClampedArray {
  const n = w * h;
  if (kind === 'wave' || kind === 'parade') {
    const parade = kind === 'parade';
    const acc = parade ? [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)] : [new Float32Array(W * H)];
    const third = W / 3;
    // Je Anzeige-Spalte genau eine Quellspalte (gleichmäßig, ohne Streifen oder Lücken)
    const span = parade ? Math.floor(third) - 2 : W;
    const srcCol = Array.from({ length: span }, (_, cx) => Math.min(w - 1, Math.floor((cx * w) / span)));
    for (let y = 0; y < h; y++) for (let cx = 0; cx < span; cx++) {
      const i = (y * w + srcCol[cx]) * 4;
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
      if (parade) {
        [r, g, b].forEach((v, k) => { acc[k][Math.round((1 - v) * (H - 1)) * W + Math.floor(k * third) + 1 + cx] += 1; });
      } else {
        acc[0][Math.round((1 - luma(r, g, b)) * (H - 1)) * W + cx] += 1;
      }
    }
    const gain = (H / h) / (parade ? 2 : 6);
    return paint(acc, parade ? [[1, 0.25, 0.25], [0.3, 1, 0.3], [0.35, 0.5, 1]] : [[0.75, 1, 0.8]], W, H, gain);
  }
  if (kind === 'vector') {
    const acc = new Float32Array(W * H);
    const S = Math.min(W, H), ox = (W - S) / 2, oy = (H - S) / 2;
    const cols = new Float32Array(W * H * 3);
    for (let i = 0; i < n; i++) {
      const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255;
      const cb = -0.1146 * r - 0.3854 * g + 0.5 * b, cr = 0.5 * r - 0.4542 * g - 0.0458 * b;
      const X = Math.round(ox + (0.5 + cb * 0.9) * (S - 1)), Y = Math.round(oy + (0.5 - cr * 0.9) * (S - 1));
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const j = Y * W + X;
      acc[j] += 1; cols[j * 3] += r; cols[j * 3 + 1] += g; cols[j * 3 + 2] += b;
    }
    const out = new Uint8ClampedArray(W * H * 4);
    const gain = (S * S) / n / 3;
    for (let j = 0; j < W * H; j++) {
      out[j * 4 + 3] = 255;
      const v = acc[j];
      if (!v) continue;
      const a = Math.min(1, Math.sqrt(v * gain)) * 0.85 + 0.15;
      // Punkte in ihrer eigenen (aufgehellten) Farbe zeigen
      for (let c = 0; c < 3; c++) out[j * 4 + c] = Math.min(255, (0.35 + (cols[j * 3 + c] / v) * 0.65) * a * 255);
    }
    return out;
  }
  // Histogramm: drei überlagerte Kanäle
  const bins = [new Float32Array(256), new Float32Array(256), new Float32Array(256)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) bins[c][px[i * 4 + c]] += 1;
  let mx = 1;
  for (const b of bins) for (let i = 1; i < 255; i++) mx = Math.max(mx, b[i]); // Ränder (reines Schwarz/Weiß) nicht mitzählen
  const out = new Uint8ClampedArray(W * H * 4);
  for (let x = 0; x < W; x++) {
    const bi = Math.min(255, Math.floor((x / W) * 256));
    const hh = bins.map((b) => Math.min(1, b[bi] / mx) * (H - 1));
    for (let y = 0; y < H; y++) {
      const j = (y * W + x) * 4, up = H - 1 - y;
      out[j] = up <= hh[0] ? 230 : 0; out[j + 1] = up <= hh[1] ? 200 : 0; out[j + 2] = up <= hh[2] ? 255 : 0; out[j + 3] = 255;
    }
  }
  return out;
}

/** Durchschnittliche Helligkeit, Anteil zu dunkler/zu heller Pixel (für den Hinweis unter der Anzeige) */
export function exposureInfo(px: Uint8Array): { mean: number; dark: number; bright: number } {
  const n = px.length / 4;
  let s = 0, d = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const l = luma(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) / 255;
    s += l; if (l < 0.03) d++; if (l > 0.97) b++;
  }
  return { mean: s / n, dark: d / n, bright: b / n };
}
