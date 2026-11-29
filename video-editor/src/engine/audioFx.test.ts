import { describe, it, expect } from 'vitest';
import { volumeKeyAt, distortionCurve, hasFx, FX_PRESETS } from './audioFx';

describe('Lautstärke-Verlauf', () => {
  it('ohne Punkte = 1', () => expect(volumeKeyAt({}, 3)).toBe(1));
  it('interpoliert linear und hält die Enden', () => {
    const c = { volumeKeys: [{ t: 2, v: 0 }, { t: 0, v: 1 }] };
    expect(volumeKeyAt(c, 0)).toBe(1);
    expect(volumeKeyAt(c, 1)).toBeCloseTo(0.5);
    expect(volumeKeyAt(c, 5)).toBe(0);
    expect(volumeKeyAt({ volumeKeys: [{ t: 1, v: 0.3 }] }, 0)).toBe(0.3);
  });
});

describe('Klang-Effekte', () => {
  it('Verzerrung: bei 0 linear, sonst begrenzt und symmetrisch', () => {
    const lin = distortionCurve(0, 5);
    expect([...lin]).toEqual([-1, -0.5, 0, 0.5, 1]);
    const d = distortionCurve(1, 101);
    expect(d[50]).toBeCloseTo(0);
    expect(d[100]).toBeCloseTo(1);
    expect(d[75]).toBeGreaterThan(0.5); // Mittelwerte werden angehoben (Sättigung)
    expect(d[25]).toBeCloseTo(-d[75]);
  });
  it('erkennt, ob überhaupt Effekte aktiv sind', () => {
    expect(hasFx(undefined)).toBe(false);
    expect(hasFx({ eq: [0, 0, 0, 0, 0], pan: 0 })).toBe(false);
    expect(hasFx({ mono: true })).toBe(true);
    expect(FX_PRESETS.filter((p) => p.id !== 'none').every((p) => hasFx(p.fx))).toBe(true);
  });
});
