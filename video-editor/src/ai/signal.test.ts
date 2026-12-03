import { describe, expect, it } from 'vitest';
import { frameStats, speechLike } from './signal';

const img = (w: number, h: number, f: (x: number, y: number) => [number, number, number]) => {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; }
  return px;
};

describe('Messwerte', () => {
  it('Schachbrett ist schärfer als Fläche, Helligkeit und Farbe stimmen', () => {
    const flat = frameStats(img(32, 32, () => [128, 128, 128]), 32, 32);
    const sharp = frameStats(img(32, 32, (x, y) => ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0])), 32, 32);
    const red = frameStats(img(32, 32, () => [220, 20, 20]), 32, 32);
    expect(sharp.sharp).toBeGreaterThan(0.9); expect(flat.sharp).toBeLessThan(0.01);
    expect(flat.bright).toBeCloseTo(0.5, 1); expect(red.color).toBeGreaterThan(0.8); expect(flat.color).toBe(0);
  });
  it('Silben-Rhythmus = Sprache, gleichmäßiges Rauschen nicht', () => {
    const sr = 8000, n = sr * 6;
    const speech = new Float32Array(n), noise = new Float32Array(n);
    let s = 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const syl = t > 1 && t < 4 ? Math.max(0, Math.sin(2 * Math.PI * 5 * t)) ** 2 : 0; // 5 Silben/s
      speech[i] = syl * Math.sin(2 * Math.PI * 220 * t) * 0.5;
      noise[i] = rnd() * 0.2;
    }
    const sp = speechLike(speech, sr);
    expect(sp.length).toBeGreaterThan(0); expect(sp[0][0]).toBeGreaterThan(0.7); expect(sp[sp.length - 1][1]).toBeLessThan(4.4);
    expect(speechLike(noise, sr)).toEqual([]);
  });
});
