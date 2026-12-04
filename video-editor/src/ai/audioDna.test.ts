import { describe, it, expect } from 'vitest';
import { energyCurve, analyzeDna, fitWindow, cutPoints, sfxPoints, barGrid } from './audioDna';

// Song-Verlauf (10 Werte/s): 8 s Intro leise, 16 s Aufbau steigend, 16 s Drop laut, 8 s Strophe, 8 s Outro leise
function song(): Float32Array {
  const parts: [number, number, number][] = [[8, 0.15, 0.15], [16, 0.35, 0.55], [16, 0.95, 0.95], [8, 0.5, 0.5], [8, 0.1, 0.1]];
  const out: number[] = [];
  for (const [sec, a, b] of parts) for (let i = 0; i < sec * 10; i++) out.push(a + ((b - a) * i) / (sec * 10));
  return Float32Array.from(out);
}
const beats120 = (dur: number) => Array.from({ length: Math.floor(dur / 0.5) }, (_, i) => i * 0.5);

describe('Audio DNA', () => {
  it('Lautstärkeverlauf wird auf 0..1 normiert', () => {
    const sr = 1000, x = new Float32Array(sr * 4);
    for (let i = 0; i < x.length; i++) x[i] = (i < sr * 2 ? 0.05 : 0.8) * Math.sin(i * 0.3);
    const e = energyCurve(x, sr, 10);
    expect(e.length).toBe(40);
    expect(e[5]).toBeLessThan(0.1);
    expect(e[35]).toBeGreaterThan(0.9);
  });

  it('Taktraster: jeder 4. Beat, ohne Tempo alle 2 s', () => {
    expect(barGrid(10, beats120(10)).slice(0, 3)).toEqual([0, 2, 4]);
    expect(barGrid(7, [])).toEqual([0, 2, 4, 6]);
  });

  it('erkennt Intro, Aufbau, Drop und Outro', () => {
    const e = song();
    const dna = analyzeDna(e, 10, beats120(56), 120);
    const kinds = dna.sections.map((s) => s.kind);
    expect(kinds[0]).toBe('intro');
    expect(kinds).toContain('aufbau');
    expect(kinds).toContain('drop');
    expect(kinds[kinds.length - 1]).toBe('outro');
    expect(dna.drops.length).toBe(1);
    expect(Math.abs(dna.drops[0] - 24)).toBeLessThanOrEqual(2);
  });

  it('gleichmäßige Musik: ein Abschnitt, kein Drop', () => {
    const dna = analyzeDna(new Float32Array(300).fill(0.6), 10, beats120(30), 120);
    expect(dna.sections.length).toBe(1);
    expect(dna.drops).toEqual([]);
  });

  it('kürzen: Ausschnitt enthält den Drop, startet auf einem Takt, ist nicht länger als gewünscht', () => {
    const dna = analyzeDna(song(), 10, beats120(56), 120);
    const w = fitWindow(dna, 20);
    expect(w.end - w.start).toBeLessThanOrEqual(20 + 1e-6);
    expect(w.end - w.start).toBeGreaterThan(15);
    expect(dna.bars).toContain(w.start);
    expect(dna.drops[0]).toBeGreaterThan(w.start);
    expect(dna.drops[0]).toBeLessThan(w.end);
    expect(fitWindow(dna, 100)).toEqual({ start: 0, end: dna.duration, fadeOut: 0 });
  });

  it('Schnittpunkte: im Drop dichter als im Intro, alle auf Beats', () => {
    const dna = analyzeDna(song(), 10, beats120(56), 120);
    const cuts = cutPoints(dna, 0, 56);
    const drop = dna.sections.find((s) => s.kind === 'drop')!;
    const intro = dna.sections[0];
    const inDrop = cuts.filter((t) => t >= drop.start && t < drop.end).length / (drop.end - drop.start);
    const inIntro = cuts.filter((t) => t >= intro.start && t < intro.end).length / (intro.end - intro.start);
    expect(inDrop).toBeGreaterThan(inIntro);
    expect(cuts.every((t) => Math.abs(t * 2 - Math.round(t * 2)) < 1e-9)).toBe(true);
  });

  it('Soundeffekte: Riser + Treffer am Drop, Whoosh an anderen Wechseln, nur im Bereich', () => {
    const dna = analyzeDna(song(), 10, beats120(56), 120);
    const p = sfxPoints(dna, 0, 56);
    expect(p.filter((x) => x.kind === 'riser').map((x) => x.t)).toEqual(dna.drops);
    expect(p.filter((x) => x.kind === 'impact').length).toBe(1);
    expect(p.some((x) => x.kind === 'whoosh')).toBe(true);
    expect(sfxPoints(dna, 30, 40).filter((x) => x.kind !== 'whoosh')).toEqual([]);
  });
});
