import { describe, it, expect } from 'vitest';
import { pitchShift, normalize, noiseGate, rms, peak, zeroCrossings, dbToGain, estimateNoiseFloorDb } from './dsp';

const SR = 16000;
const sine = (f: number, s: number, a = 0.5) => Float32Array.from({ length: SR * s }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));

describe('pitchShift', () => {
  for (const ratio of [0.75, 1.33]) {
    it(`verschiebt die Tonhöhe um ×${ratio} bei gleicher Länge`, () => {
      const x = sine(300, 2);
      const y = pitchShift(x, ratio);
      expect(y.length).toBe(x.length);
      const zx = zeroCrossings(x, 4000, 28000), zy = zeroCrossings(y, 4000, 28000);
      expect(zy / zx).toBeGreaterThan(ratio * 0.93);
      expect(zy / zx).toBeLessThan(ratio * 1.07);
    });
  }
});

describe('normalize', () => {
  it('hebt leise Sprache auf ca. −18 dBFS und begrenzt Spitzen', () => {
    const x = sine(220, 1, 0.02);
    normalize([x], -18, -1);
    expect(20 * Math.log10(rms(x))).toBeGreaterThan(-19);
    expect(20 * Math.log10(rms(x))).toBeLessThan(-17);
    const y = new Float32Array(SR); y[100] = 0.5; for (let i = 200; i < SR; i++) y[i] = 0.01 * Math.sin(i / 5);
    normalize([y], -6, -1);
    expect(peak(y)).toBeLessThanOrEqual(dbToGain(-1) + 1e-6);
  });
});

describe('noiseGate', () => {
  it('senkt Rauschen in Pausen ab und lässt Sprache durch', () => {
    const x = new Float32Array(SR * 2);
    let seed = 1;
    for (let i = 0; i < x.length; i++) { seed = (seed * 16807) % 2147483647; x[i] = ((seed / 2147483647) - 0.5) * 0.01; }
    for (let i = SR; i < SR * 1.5; i++) x[i] += 0.4 * Math.sin((2 * Math.PI * 200 * i) / SR);
    expect(estimateNoiseFloorDb(x, SR)).toBeLessThan(-40);
    const before = rms(x.subarray(2000, 12000)), speechBefore = rms(x.subarray(SR + 3000, SR + 7000));
    noiseGate(x, SR);
    expect(rms(x.subarray(2000, 12000))).toBeLessThan(before * 0.2);
    expect(rms(x.subarray(SR + 3000, SR + 7000))).toBeGreaterThan(speechBefore * 0.9);
  });
});
