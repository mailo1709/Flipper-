import { describe, it, expect } from 'vitest';
import { envelope, syncOffsets, normalizeCuts, autoCuts, buildMulticam, bestLag, type Angle } from './multicamCore';
import { strokeWidth } from './drawCore';

/** Test-Ton: Klatscher/Wörter an festen Zeiten, mit Rauschen */
function signal(events: number[], dur: number, sr = 8000, shift = 0, gain = 1, seed = 1) {
  const x = new Float32Array(Math.round(dur * sr));
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  for (let i = 0; i < x.length; i++) x[i] = rnd() * 0.02;
  for (const e of events) {
    const i0 = Math.round((e + shift) * sr);
    for (let k = 0; k < sr * 0.15 && i0 + k < x.length; k++) if (i0 + k >= 0) x[i0 + k] += gain * Math.sin(k * 0.3) * Math.exp(-k / (sr * 0.05));
  }
  return x;
}

describe('Multicam: Synchronisieren per Ton', () => {
  const ev = [0.8, 1.9, 2.4, 4.1, 5.0, 6.6, 7.3, 9.1, 10.4, 11.2];
  it('findet den Versatz zweier Kameras (auf 1 Bild genau)', () => {
    const sr = 8000;
    const a = envelope(signal(ev, 14, sr, 0, 1, 1), sr);
    // Kamera B hat 1,37 s früher aufgenommen → Ereignisse liegen bei b 1,37 s später; anderes Mikro (leiser, eigenes Rauschen)
    const b = envelope(signal(ev, 16, sr, 1.37, 0.4, 7), sr);
    const { offsets, scores } = syncOffsets([a, b]);
    expect(offsets[0]).toBe(0);
    expect(Math.abs(offsets[1] - 1.37)).toBeLessThan(1 / 30);
    expect(scores[1]).toBeGreaterThan(0.3);
  });
  it('auch negativer Versatz (Kamera startete später)', () => {
    const sr = 8000;
    const a = envelope(signal(ev, 14, sr, 0.9), sr), b = envelope(signal(ev.slice(2), 12, sr, -1.1, 1, 3), sr);
    const { offsets } = syncOffsets([a, b]);
    expect(Math.abs(offsets[1] - -2)).toBeLessThan(1 / 30);
  });
  it('Kreuzkorrelation direkt', () => {
    const a = new Float32Array(50), b = new Float32Array(50);
    a[20] = 1; b[27] = 1;
    expect(bestLag(b, a, 20).lag).toBe(7);
  });
});

describe('Multicam: Schnitt', () => {
  const angles: Angle[] = [{ assetId: 'A', offset: 0, duration: 10 }, { assetId: 'B', offset: 1.5, duration: 12 }, { assetId: 'C', offset: -3, duration: 9 }];
  it('Schnittliste aufräumen', () => {
    expect(normalizeCuts([{ t: 5, angle: 1 }, { t: 2, angle: 1 }, { t: 2.1, angle: 2 }, { t: 7, angle: 2 }], 10)).toEqual([{ t: 0, angle: 2 }, { t: 5, angle: 1 }, { t: 7, angle: 2 }]);
  });
  it('baut Bild-Segmente mit richtigen Quellzeiten und durchgehenden Ton', () => {
    const { video, audio } = buildMulticam(angles, [{ t: 0, angle: 0 }, { t: 4, angle: 1 }, { t: 7, angle: 2 }], 1, 20);
    expect(video.map((c) => [c.assetId, c.start, c.duration, c.inPoint])).toEqual([['A', 20, 4, 0], ['B', 24, 3, 5.5], ['C', 27, 3, 4]]);
    expect(video.every((c) => c.volume === 0)).toBe(true);
    expect(audio).toMatchObject({ assetId: 'B', start: 20, inPoint: 1.5, duration: 10, track: 'voice' });
  });
  it('Winkel ohne Material an der Stelle → anderer Winkel', () => {
    const { video } = buildMulticam(angles, [{ t: 0, angle: 2 }], 0, 0); // C beginnt erst bei t=3
    expect(video[0].assetId).toBe('A');
  });
  it('„Wer spricht“ wählt den lautesten Winkel', () => {
    const r = 100, n = 10 * r;
    const e = [new Float32Array(n).fill(0.1), new Float32Array(n + 150).fill(0.1)];
    for (let i = 0; i < 4 * r; i++) e[0][i] = 1;            // A spricht 0–4 s
    for (let i = 5.5 * r; i < 9.5 * r; i++) e[1][i] = 1;    // B spricht 4–8 s (Achse A)
    const cuts = autoCuts(e, [{ assetId: 'A', offset: 0, duration: 10 }, { assetId: 'B', offset: 1.5, duration: 11.5 }], r, 2);
    expect(cuts[0].angle).toBe(0);
    expect(cuts.find((c) => c.angle === 1)!.t).toBeGreaterThanOrEqual(3.5);
    expect(cuts.find((c) => c.angle === 1)!.t).toBeLessThanOrEqual(4.5);
  });
});

describe('Zeichnen', () => {
  it('Pencil-Druck macht den Stift dicker, Marker bleibt gleich', () => {
    expect(strokeWidth({ brush: 'pen', size: 10 }, 1)).toBeGreaterThan(strokeWidth({ brush: 'pen', size: 10 }, 0.2));
    expect(strokeWidth({ brush: 'marker', size: 10 }, 1)).toBe(strokeWidth({ brush: 'marker', size: 10 }, 0));
  });
});
