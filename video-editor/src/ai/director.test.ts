import { describe, expect, it } from 'vitest';
import { autoTarget, candidates, chooseShots, fitToBeats, musicClip, scoreSample, sfxClips, shotsToClips, type DirectorOpts, type MediaProfile, type Sample } from './director';

const samples = (dur: number, f: (t: number) => Partial<Sample> = () => ({})): Sample[] =>
  Array.from({ length: Math.floor(dur * 2) }, (_, i) => ({ t: i / 2, sharp: 0.7, bright: 0.5, motion: 0.08, color: 0.5, ...f(i / 2) }));
const vid = (id: string, dur: number, extra: Partial<MediaProfile> = {}, f?: (t: number) => Partial<Sample>): MediaProfile =>
  ({ assetId: id, kind: 'video', duration: dur, order: 0, samples: samples(dur, f), cuts: [], speech: [], ...extra });
const O: DirectorOpts = { style: 'ausgewogen', target: 20, transitions: true, zooms: true, keepSpeech: true };

describe('KI-Regie: Bewertung', () => {
  it('scharf + gut belichtet schlägt dunkel/unscharf/verwackelt', () => {
    const good = scoreSample({ t: 0, sharp: 0.8, bright: 0.5, motion: 0.1, color: 0.6 });
    expect(good).toBeGreaterThan(scoreSample({ t: 0, sharp: 0.8, bright: 0.04, motion: 0.1, color: 0.6 }));
    expect(good).toBeGreaterThan(scoreSample({ t: 0, sharp: 0.1, bright: 0.5, motion: 0.1, color: 0.6 }));
    expect(good).toBeGreaterThan(scoreSample({ t: 0, sharp: 0.8, bright: 0.5, motion: 0.6, color: 0.6 }));
  });
  it('Kandidaten überschreiten nie einen Szenenwechsel und zerschneiden keine Sprache', () => {
    const p = vid('a', 20, { cuts: [7], speech: [[10, 13]] });
    const cs = candidates(p, 'ausgewogen', true);
    for (const c of cs) {
      if (c.speech) { expect(c.inPoint).toBe(10); expect(c.dur).toBeCloseTo(3); continue; }
      expect(c.inPoint < 7 && c.inPoint + c.dur > 7).toBe(false);
      expect(c.inPoint < 13 && c.inPoint + c.dur > 10).toBe(false);
    }
    expect(cs.some((c) => c.speech)).toBe(true);
  });
});

describe('KI-Regie: Auswahl', () => {
  it('trifft die Ziellänge, nimmt gute Stellen, schlechte (dunkle) nicht', () => {
    const p = vid('a', 60, {}, (t) => (t >= 20 && t < 40 ? { bright: 0.02, sharp: 0.05 } : {}));
    const shots = chooseShots([p], O);
    const total = shots.reduce((a, s) => a + s.dur, 0);
    expect(total).toBeGreaterThan(17); expect(total).toBeLessThan(21);
    expect(shots.every((s) => s.inPoint + s.dur <= 20.01 || s.inPoint >= 40 - 0.01)).toBe(true);
    // chronologisch
    for (let i = 1; i < shots.length; i++) expect(shots[i].inPoint).toBeGreaterThan(shots[i - 1].inPoint);
  });
  it('jedes Medium kommt vor, Reihenfolge wie importiert', () => {
    const ps = [vid('a', 30, { order: 0 }), vid('b', 30, { order: 1 }), { assetId: 'img', kind: 'image', duration: 0, order: 2, samples: samples(1), cuts: [], speech: [] } as MediaProfile];
    const shots = chooseShots(ps, { ...O, target: 15 });
    expect(new Set(shots.map((s) => s.assetId))).toEqual(new Set(['a', 'b', 'img']));
    expect(shots.map((s) => s.order)).toEqual([...shots.map((s) => s.order)].sort());
  });
  it('automatische Länge zwischen 15 und 60 s', () => {
    expect(autoTarget([vid('a', 600)], 'ausgewogen')).toBe(60);
    expect(autoTarget([vid('a', 30)], 'ausgewogen')).toBe(15);
  });
});

describe('KI-Regie: Takt, Clips, Musik, Sounds', () => {
  it('Schnitte landen auf Schlägen', () => {
    const beats = Array.from({ length: 80 }, (_, i) => i * 0.5);
    const shots = fitToBeats([{ assetId: 'a', kind: 'video', inPoint: 0, dur: 1.7, score: 1, speech: false, order: 0 }, { assetId: 'a', kind: 'video', inPoint: 5, dur: 2.2, score: 1, speech: false, order: 0 }], beats);
    let t = 0;
    for (const s of shots) { t += s.dur; expect(Math.abs(t * 2 - Math.round(t * 2))).toBeLessThan(1e-6); }
  });
  it('Clips liegen lückenlos, Sprache behält Ton, Bilder bekommen Kamerafahrt', () => {
    const shots = [
      { assetId: 'a', kind: 'video' as const, inPoint: 2, dur: 2, score: 1, speech: false, order: 0 },
      { assetId: 'a', kind: 'video' as const, inPoint: 8, dur: 3, score: 1, speech: true, order: 0 },
      { assetId: 'i', kind: 'image' as const, inPoint: 0, dur: 2.5, score: 1, speech: false, order: 1 },
    ];
    const r = shotsToClips(shots, O);
    expect(r.clips.map((c) => c.start)).toEqual([0, 2, 5]);
    expect(r.duration).toBeCloseTo(7.5);
    expect(r.clips[1].volume).toBe(1); expect(r.clips[0].volume).toBeLessThan(0.5);
    expect(r.clips[2].kenBurns).toBeTruthy();
    expect(r.clips[0].keyframes?.length).toBe(2);
    expect(r.speech).toEqual([[2, 5]]);
    expect(r.cutTimes).toEqual([2, 5]);
  });
  it('Musik wird unter Sprache leiser und nicht länger als das Video', () => {
    const m = musicClip('m', 120, 30, [[10, 14]], false);
    expect(m.duration).toBe(30);
    expect(m.volumeKeys!.some((k) => k.v < 0.3 && k.t >= 10 && k.t <= 14)).toBe(true);
  });
  it('Soundeffekte nur an Übergängen und mit Abstand', () => {
    const s = sfxClips([1, 1.5, 4, 9], [{ id: 'w', duration: 0.8 }], 'ausgewogen', new Set([1, 1.5, 9]));
    expect(s.map((c) => c.start)).toEqual([0.75, 8.75]);
  });
});
