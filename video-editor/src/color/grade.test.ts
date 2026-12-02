import { describe, it, expect } from 'vitest';
import { curveFn, bakeCurves, hasCurves, bandWeight, HSL_BANDS, wheelRgb, hueRgb, rgbHsl, qualMatte, DEFAULT_QUAL, isNeutralGrade, hslUniform } from './grade';
import { scopeImage, exposureInfo } from './scopes';

describe('Kurven', () => {
  it('Standardkurve ist die Gerade', () => {
    const f = curveFn(undefined);
    for (const x of [0, 0.1, 0.5, 0.9, 1]) expect(f(x)).toBeCloseTo(x, 5);
  });
  it('geht exakt durch die Punkte und bleibt monoton (kein Überschwingen)', () => {
    const pts: [number, number][] = [[0, 0], [0.25, 0.1], [0.5, 0.5], [0.75, 0.95], [1, 1]];
    const f = curveFn(pts);
    for (const [x, y] of pts) expect(f(x)).toBeCloseTo(y, 5);
    let prev = -1;
    for (let i = 0; i <= 200; i++) { const y = f(i / 200); expect(y).toBeGreaterThanOrEqual(prev - 1e-9); expect(y).toBeLessThanOrEqual(1); prev = y; }
  });
  it('flache Stücke bleiben flach', () => {
    const f = curveFn([[0, 0.2], [0.4, 0.2], [1, 1]]);
    expect(f(0.2)).toBeCloseTo(0.2, 5);
  });
  it('Textur: Gesamtkurve und Farbkurve werden verkettet', () => {
    const t = bakeCurves({ curves: { m: [[0, 0], [1, 0.5]], r: [[0, 1], [1, 0]] } });
    // x = 1 → Gesamt 0.5 → Rot invertiert 0.5, Grün/Blau 0.5
    expect(t[255 * 4]).toBe(128); expect(t[255 * 4 + 1]).toBe(128);
    // x = 0 → Gesamt 0 → Rot 1
    expect(t[0]).toBe(255); expect(t[1]).toBe(0);
    expect(hasCurves({ curves: { m: [[0, 0], [1, 1]] } })).toBe(false);
    expect(hasCurves({ curves: { g: [[0, 0], [0.5, 0.6], [1, 1]] } })).toBe(true);
  });
});

describe('HSL je Farbe', () => {
  it('Gewichte summieren sich überall zu 1', () => {
    for (let h = 0; h < 360; h += 7) {
      const s = HSL_BANDS.reduce((a, _, i) => a + bandWeight(h, i), 0);
      expect(s).toBeCloseTo(1, 5);
    }
  });
  it('Mitte eines Bereichs gehört nur ihm', () => {
    expect(bandWeight(225, 5)).toBeCloseTo(1); // Blau
    expect(bandWeight(225, 4)).toBe(0);
    expect(bandWeight(350, 0)).toBeGreaterThan(0.5); // fast Rot (über 0° hinweg)
  });
  it('Uniform skaliert Farbton auf ±30°', () => {
    const u = hslUniform({ hsl: [[1, 0.5, -0.2]] });
    expect([u[0], u[1], u[2]].map((v) => +v.toFixed(3))).toEqual([30, 0.5, -0.2]);
    expect(u.length).toBe(24);
  });
});

describe('Farbräder', () => {
  it('Mitte ändert nichts, Helligkeit wirkt auf alle Kanäle', () => {
    expect(wheelRgb({ x: 0, y: 0, l: 0 }, 0.3)).toEqual([0, 0, 0]);
    const [r, g, b] = wheelRgb({ x: 0, y: 0, l: 1 }, 0.3);
    expect(r).toBeCloseTo(0.3); expect(g).toBeCloseTo(0.3); expect(b).toBeCloseTo(0.3);
  });
  it('rechts = Rot, oben links ≈ Blau-Grün, Verschiebung ist helligkeitsneutral', () => {
    const red = wheelRgb({ x: 1, y: 0, l: 0 }, 1);
    expect(red[0]).toBeGreaterThan(0); expect(red[1]).toBeLessThan(0);
    expect(0.2126 * red[0] + 0.7152 * red[1] + 0.0722 * red[2]).toBeCloseTo(0, 5);
    const blue = wheelRgb({ x: Math.cos((225 * Math.PI) / 180), y: Math.sin((225 * Math.PI) / 180), l: 0 }, 1);
    expect(blue[2]).toBeGreaterThan(blue[0]);
  });
  it('Farbton → RGB', () => {
    expect(hueRgb(0)).toEqual([1, 0, 0]);
    expect(hueRgb(120)).toEqual([0, 1, 0]);
    expect(hueRgb(240)).toEqual([0, 0, 1]);
  });
});

describe('Farbe auswählen (Qualifier)', () => {
  it('RGB → HSL', () => {
    const [h, s, l] = rgbHsl(0, 0.5, 1);
    expect(h).toBeCloseTo(210, 0); expect(s).toBeCloseTo(1, 2); expect(l).toBeCloseTo(0.5, 2);
    expect(rgbHsl(0.5, 0.5, 0.5)).toEqual([0, 0, 0.5]);
  });
  it('wählt die Zielfarbe, aber nicht Grau oder andere Farben', () => {
    const q = { ...DEFAULT_QUAL, hue: 210, width: 40, soft: 0.2 };
    expect(qualMatte(q, 210, 0.8, 0.5)).toBeCloseTo(1);
    expect(qualMatte(q, 30, 0.8, 0.5)).toBe(0);
    expect(qualMatte(q, 210, 0.02, 0.5)).toBe(0);
    expect(qualMatte({ ...q, invert: true }, 30, 0.8, 0.5)).toBe(1);
  });
});

describe('Neutral-Erkennung', () => {
  it('leere oder genullte Korrektur ist neutral', () => {
    expect(isNeutralGrade(undefined)).toBe(true);
    expect(isNeutralGrade({ lift: { x: 0, y: 0, l: 0 }, hsl: [[0, 0, 0]], curves: { m: [[0, 0], [1, 1]] } })).toBe(true);
    expect(isNeutralGrade({ vibrance: 0.2 })).toBe(false);
    expect(isNeutralGrade({ qual: { ...DEFAULT_QUAL, on: false } })).toBe(true);
  });
});

describe('Messanzeigen', () => {
  const frame = (w: number, h: number, fn: (x: number, y: number) => [number, number, number]) => {
    const px = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = fn(x, y); px.set([r, g, b, 255], (y * w + x) * 4); }
    return px;
  };
  const bright = (img: Uint8ClampedArray, W: number, x: number, y: number) => { const i = (y * W + x) * 4; return img[i] + img[i + 1] + img[i + 2]; };
  it('Wellenform: weißes Bild oben, schwarzes unten', () => {
    const W = 64, H = 50;
    const white = scopeImage('wave', frame(8, 8, () => [255, 255, 255]), 8, 8, W, H);
    expect(bright(white, W, 10, 0)).toBeGreaterThan(0);
    expect(bright(white, W, 10, H - 1)).toBe(0);
    const black = scopeImage('wave', frame(8, 8, () => [0, 0, 0]), 8, 8, W, H);
    expect(bright(black, W, 10, H - 1)).toBeGreaterThan(0);
  });
  it('Vektorskop: Grau in der Mitte, Rot oben', () => {
    const W = 101, H = 101;
    const gray = scopeImage('vector', frame(4, 4, () => [128, 128, 128]), 4, 4, W, H);
    expect(bright(gray, W, 50, 50)).toBeGreaterThan(0);
    const red = scopeImage('vector', frame(4, 4, () => [255, 0, 0]), 4, 4, W, H);
    expect(bright(red, W, 50, 50)).toBe(0);
    let top = -1;
    for (let y = 0; y < H && top < 0; y++) for (let x = 0; x < W; x++) if (bright(red, W, x, y)) { top = y; break; }
    expect(top).toBeLessThan(50);
  });
  it('Histogramm und Belichtungs-Hinweis', () => {
    const px = frame(10, 10, (x) => (x < 5 ? [0, 0, 0] : [128, 128, 128]));
    const img = scopeImage('hist', px, 10, 10, 64, 40);
    expect(img.length).toBe(64 * 40 * 4);
    const info = exposureInfo(px);
    expect(info.dark).toBeCloseTo(0.5); expect(info.bright).toBe(0);
  });
});
