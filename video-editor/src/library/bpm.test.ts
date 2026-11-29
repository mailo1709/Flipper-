import { describe, it, expect } from 'vitest';
import { estimateBpm } from './bpm';
import { tokenize, queryTokens } from './tokenize';

function clickTrack(bpm: number, seconds: number, sr = 22050, swing = 0) {
  const x = new Float32Array(seconds * sr);
  const period = (60 / bpm) * sr;
  for (let k = 0; k * period < x.length; k++) {
    const start = Math.round(k * period + (k % 2 ? swing * period : 0));
    for (let i = 0; i < 400 && start + i < x.length; i++) x[start + i] += Math.sin(i * 0.3) * Math.exp(-i / 80) * (k % 4 === 0 ? 1 : 0.6);
  }
  for (let i = 0; i < x.length; i++) x[i] += (Math.random() - 0.5) * 0.02; // leichtes Rauschen
  return x;
}

describe('estimateBpm', () => {
  for (const bpm of [80, 100, 120, 128, 150, 174]) {
    it(`erkennt ${bpm} BPM`, () => {
      const r = estimateBpm(clickTrack(bpm, 30), 22050)!;
      expect(Math.abs(r - bpm)).toBeLessThanOrEqual(2);
    });
  }
  it('liefert undefined für zu kurze Signale', () => {
    expect(estimateBpm(new Float32Array(1000), 22050)).toBeUndefined();
  });
});

describe('tokenize', () => {
  it('zerlegt, verkleinert, entfernt Akzente und ergänzt Umlaut-Umschrift', () => {
    expect(tokenize('Größte Überraschung, épic-Drums 2').sort()).toEqual(['drums', 'epic', 'groesste', 'grosste', 'uberraschung', 'ueberraschung']);
    expect(tokenize('a b')).toEqual([]);
    // macOS-Dateinamen: zerlegte Umlaute (u + Trema)
    expect(tokenize('U\u0308berfahrt')).toEqual(expect.arrayContaining(['uberfahrt', 'ueberfahrt']));
  });
  it('Suchwörter sind präfix-tauglich', () => {
    expect(queryTokens('  Epi Drum ')).toEqual(['epi', 'drum']);
  });
});
