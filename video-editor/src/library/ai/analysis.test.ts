import { describe, it, expect } from 'vitest';
import { speechSegments, beatTimes, snapDurationsToBeats, frameDiff, sceneCuts, autoColor, toGray, trackStep } from './analysis';

const SR = 16000;
function tone(sec: number, amp = 0.5, f = 220) { const x = new Float32Array(Math.round(sec * SR)); for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * f * i) / SR); return x; }
function concat(...p: Float32Array[]) { const x = new Float32Array(p.reduce((a, b) => a + b.length, 0)); let o = 0; for (const q of p) { x.set(q, o); o += q.length; } return x; }

describe('Stille entfernen', () => {
  it('findet die Sprach-Abschnitte zwischen Pausen', () => {
    const x = concat(tone(1), tone(1.2, 0.0005), tone(0.8), tone(0.2, 0), tone(0.5));
    const s = speechSegments(x, SR, { pad: 0 });
    // kurze Pause (0,2 s) wird nicht geschnitten, lange (1,2 s) schon
    expect(s.length).toBe(2);
    expect(s[0][0]).toBeCloseTo(0, 1);
    expect(s[0][1]).toBeCloseTo(1, 1);
    expect(s[1][0]).toBeCloseTo(2.2, 1);
    expect(s[1][1]).toBeCloseTo(3.7, 1);
  });
  it('reine Stille → nichts', () => expect(speechSegments(new Float32Array(SR), SR)).toEqual([]));
});

describe('Beats', () => {
  it('findet Beats bei 120 BPM mit Versatz', () => {
    const x = new Float32Array(SR * 8);
    for (let b = 0.13; b < 8; b += 0.5) for (let i = 0; i < 800; i++) x[Math.round(b * SR) + i] = Math.exp(-i / 200) * (i % 7 < 3 ? 0.9 : -0.9);
    const bt = beatTimes(x, SR, 120);
    expect(bt.length).toBeGreaterThan(14);
    for (const t of bt.slice(0, 10)) expect(Math.abs(((t - 0.13) / 0.5) - Math.round((t - 0.13) / 0.5))).toBeLessThan(0.05);
  });
  it('legt Schnitte auf Beats und hält die Quellenlänge ein', () => {
    const beats = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
    const d = snapDurationsToBeats([1.2, 2.2, 0.3], [10, 2.2, 10], beats, 0);
    expect(d[0]).toBeCloseTo(1);
    expect(d[1]).toBeCloseTo(2); // max 2,2 s → nächster Beat 3,0
    expect(d[0] + d[1] + d[2]).toBeCloseTo(3.5);
  });
});

describe('Szenen', () => {
  const img = (rgb: [number, number, number], noise = 0, seed = 1) => { const p = new Uint8ClampedArray(32 * 32 * 4); let s = seed; for (let i = 0; i < p.length; i += 4) { s = (s * 16807) % 2147483647; const n = ((s % 100) / 100 - 0.5) * noise; p[i] = rgb[0] + n; p[i + 1] = rgb[1] + n; p[i + 2] = rgb[2] + n; p[i + 3] = 255; } return p; };
  it('Unterschied: gleiches Bild ≈ 0, andere Szene groß', () => {
    expect(frameDiff(img([100, 100, 100], 10, 1), img([100, 100, 100], 10, 2))).toBeLessThan(0.05);
    expect(frameDiff(img([20, 40, 200]), img([220, 180, 30]))).toBeGreaterThan(0.4);
  });
  it('erkennt harte Schnitte, ignoriert Rauschen', () => {
    const diffs = Array.from({ length: 40 }, (_, i) => (i === 12 || i === 30 ? 0.6 : 0.02 + (i % 3) * 0.01));
    const times = diffs.map((_, i) => i * 0.25);
    expect(sceneCuts(diffs, times)).toEqual([3, 7.5]);
    expect(sceneCuts(diffs.map(() => 0.03), times)).toEqual([]);
  });
});

describe('Auto-Farbe', () => {
  it('hellt dunkle, blaustichige Bilder auf und wärmt sie', () => {
    const p = new Uint8ClampedArray(64 * 4);
    for (let i = 0; i < p.length; i += 4) { const v = 20 + (i / 4) % 40; p[i] = v; p[i + 1] = v + 5; p[i + 2] = v + 40; p[i + 3] = 255; }
    const a = autoColor(p);
    expect(a.exposure).toBeGreaterThan(0.3);
    expect(a.temperature).toBeGreaterThan(0.05);
    expect(a.contrast).toBeGreaterThan(1);
  });
  it('lässt ein ausgewogenes Bild fast unverändert', () => {
    const p = new Uint8ClampedArray(256 * 4);
    for (let i = 0; i < 256; i++) { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = i; p[i * 4 + 3] = 255; }
    const a = autoColor(p);
    expect(Math.abs(a.exposure)).toBeLessThan(0.1);
    expect(Math.abs(a.temperature)).toBeLessThan(0.02);
    expect(a.contrast).toBeLessThan(1.05);
  });
});

describe('Bewegung verfolgen', () => {
  it('folgt einem verschobenen Quadrat', () => {
    const W = 80, H = 60;
    const frame = (x0: number, y0: number) => { const p = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; const inside = x >= x0 && x < x0 + 10 && y >= y0 && y < y0 + 10; const v = inside ? 230 : 30 + ((x * 7 + y * 13) % 20); p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; } return toGray(p, W, H); };
    let cx = 25, cy = 25;
    for (const [nx, ny] of [[24, 22], [28, 25], [33, 27]] as const) {
      const r = trackStep(frame(cx - 5, cy - 5), frame(nx - 5, ny - 5), cx, cy, 7, 8);
      expect(r.x).toBe(nx); expect(r.y).toBe(ny);
      cx = r.x; cy = r.y;
    }
  });
});
