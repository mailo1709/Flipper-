import { describe, it, expect } from 'vitest';
import { posToDb, dbToPos, dbToGain, gainToDb, levels, loudness, fmtDb, meterPos } from './mixMath';

const sine = (amp: number, sec: number, fs = 48000, hz = 1000) => { const x = new Float32Array(Math.round(sec * fs)); for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * hz * i) / fs); return x; };

describe('Fader-Kurve', () => {
  it('Eckpunkte', () => {
    expect(posToDb(0.75)).toBeCloseTo(0); expect(posToDb(1)).toBeCloseTo(6); expect(posToDb(0.25)).toBeCloseTo(-24);
    expect(posToDb(0)).toBe(-Infinity);
  });
  it('hin und zurück', () => {
    for (const p of [0.1, 0.3, 0.5, 0.74, 0.9]) expect(dbToPos(posToDb(p))).toBeCloseTo(p, 5);
    expect(dbToPos(-Infinity)).toBe(0);
  });
  it('dB ↔ Faktor', () => {
    expect(dbToGain(0)).toBe(1); expect(dbToGain(-6)).toBeCloseTo(0.501, 3); expect(dbToGain(-80)).toBe(0);
    expect(gainToDb(0.5)).toBeCloseTo(-6.02, 2); expect(gainToDb(0)).toBe(-Infinity);
    expect(fmtDb(-Infinity)).toBe('−∞'); expect(fmtDb(3)).toBe('+3.0'); expect(fmtDb(0)).toBe('0.0');
  });
});

describe('Pegel', () => {
  it('Sinus: Spitze 0 dB, Effektiv −3 dB', () => {
    const l = levels(sine(1, 0.1));
    expect(l.peak).toBeCloseTo(0, 1); expect(l.rms).toBeCloseTo(-3.01, 1);
    expect(meterPos(-30)).toBeCloseTo(0.5); expect(meterPos(-Infinity)).toBe(0);
  });
});

describe('Lautheit (BS.1770)', () => {
  it('1-kHz-Sinus 0 dBFS in einem Kanal ≈ −3,01 LUFS (Referenzwert der Norm)', () => {
    const r = loudness([sine(1, 3), new Float32Array(3 * 48000)], 48000);
    expect(r.lufs).toBeCloseTo(-3.01, 1);
  });
  it('−20 dBFS Stereo ≈ −20 LUFS, gleiche Werte bei 44,1 kHz', () => {
    const a = 0.1;
    expect(loudness([sine(a, 3), sine(a, 3)], 48000).lufs).toBeCloseTo(-20, 1);
    expect(loudness([sine(a, 3, 44100), sine(a, 3, 44100)], 44100).lufs).toBeCloseTo(-20, 1);
  });
  it('Stille wird ignoriert (Schwelle), reine Stille = −∞', () => {
    const loud = sine(0.1, 2), quiet = new Float32Array(4 * 48000);
    const mix = new Float32Array(loud.length + quiet.length); mix.set(loud); mix.set(quiet, loud.length);
    expect(loudness([mix, mix], 48000).lufs).toBeCloseTo(-20, 0);
    expect(loudness([quiet], 48000).lufs).toBe(-Infinity);
  });
});
