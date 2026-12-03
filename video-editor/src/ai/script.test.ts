import { describe, expect, it } from 'vitest';
import { alignScript, keywords, matchScore, planBroll, scriptTiming, splitScript, stem, wordsToSegments, type PoolItem } from './script';

const pool: PoolItem[] = [
  { id: 'ship', kind: 'video', duration: 20, words: ['kreuzfahrtschiff', 'schiff', 'hafen'], order: 0 },
  { id: 'sea', kind: 'video', duration: 20, words: ['meer', 'wellen'], order: 1 },
  { id: 'food', kind: 'image', duration: 0, words: ['buffet', 'essen'], order: 2 },
  { id: 'misc', kind: 'image', duration: 0, words: [], order: 3 },
];

describe('Voiceover/Skript → Bilder', () => {
  it('Stichwörter und Verwandte', () => {
    expect(stem('Schiffe')).toBe(stem('Schiff'));
    expect(keywords('Wir fahren über den Ozean')).toContain(stem('ozean'));
    expect(matchScore(keywords('Der Ozean glitzert'), pool[1])).toBeGreaterThan(0.3);
    expect(matchScore(keywords('Der Ozean glitzert'), pool[2])).toBe(0);
  });
  it('Sätze aus Whisper-Wörtern', () => {
    const w = [{ w: 'Hallo', s: 0, e: 0.4 }, { w: 'zusammen.', s: 0.4, e: 0.9 }, { w: 'Heute', s: 1.0, e: 1.3 }, { w: 'Meer', s: 1.3, e: 1.7 }];
    expect(wordsToSegments(w).map((s) => s.text)).toEqual(['Hallo zusammen.', 'Heute Meer']);
  });
  it('Skript teilen, Zeiten schätzen, auf Sprache verteilen', () => {
    const s = splitScript('Unser Schiff legt ab. Dann das Meer!\nAbends Buffet.');
    expect(s).toEqual(['Unser Schiff legt ab.', 'Dann das Meer!', 'Abends Buffet.']);
    const t = scriptTiming(s);
    expect(t[0].start).toBe(0); expect(t[1].start).toBeGreaterThan(t[0].end);
    const a = alignScript(['aaaa', 'bbbb'], [[1, 3], [4, 6]]);
    expect(a[0]).toEqual({ text: 'aaaa', start: 1, end: 3 }); expect(a[1].start).toBe(3); expect(a[1].end).toBe(6);
  });
  it('jeder Satz bekommt passendes Bild, lückenlos von 0 an', () => {
    const segs = [{ text: 'Unser Schiff legt im Hafen ab', start: 0.5, end: 3 }, { text: 'Draußen nur Wellen und Ozean', start: 3.2, end: 6 }, { text: 'Abends gibt es ein riesiges Buffet', start: 6.3, end: 8 }];
    const shots = planBroll(segs, pool);
    expect(shots[0].start).toBe(0);
    for (let i = 1; i < shots.length; i++) expect(shots[i].start).toBeCloseTo(shots[i - 1].start + shots[i - 1].dur, 2);
    expect(shots.filter((s) => s.seg === 0).every((s) => s.assetId === 'ship' || s.score === 0)).toBe(true);
    expect(shots.find((s) => s.seg === 1)!.assetId).toBe('sea');
    expect(shots.find((s) => s.seg === 2)!.assetId).toBe('food');
    // nie zweimal direkt hintereinander dasselbe
    for (let i = 1; i < shots.length; i++) expect(shots[i].assetId).not.toBe(shots[i - 1].assetId);
  });
});
