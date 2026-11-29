import { describe, it, expect } from 'vitest';
import { groupWords, chunksToWords, spreadWords, realignWords } from './build';

const W = (w: string, s: number, e: number) => ({ w, s, e });

describe('Untertitel bauen', () => {
  it('gruppiert in Karten mit max. 4 Wörtern und trennt bei Pausen/Satzende', () => {
    const words = [W('Es', 0, 0.2), W('war', 0.2, 0.4), W('eine', 0.4, 0.6), W('dunkle', 0.6, 0.9), W('Nacht.', 0.9, 1.3), W('Dann', 2.5, 2.7), W('kam', 2.7, 2.9)];
    const cards = groupWords(words);
    expect(cards.map((c) => c.words.map((w) => w.w).join(' '))).toEqual(['Es war eine dunkle', 'Nacht.', 'Dann kam']);
    expect(cards[0].end).toBe(cards[1].start); // keine Mini-Lücke
  });
  it('verteilt Satz-Zeitstempel proportional', () => {
    const ws = spreadWords('kurz verlängert', 0, 2);
    expect(ws[0].e).toBeCloseTo(ws[1].s);
    expect(ws[1].e).toBeCloseTo(2);
    expect(ws[1].e - ws[1].s).toBeGreaterThan(ws[0].e - ws[0].s);
  });
  it('wandelt Whisper-Chunks (Wort und Segment) um', () => {
    expect(chunksToWords([{ text: ' Hallo', timestamp: [0, 0.4] }, { text: ' Welt', timestamp: [0.4, null] }], 'word')).toEqual([W('Hallo', 0, 0.4), W('Welt', 0.4, 0.8)]);
    expect(chunksToWords([{ text: 'eins zwei', timestamp: [1, 2] }], 'segment')).toHaveLength(2);
  });
  it('ordnet Wörter nach Textänderung neu zu', () => {
    const old = [W('a', 0, 1), W('b', 1, 2)];
    expect(realignWords('x y', old, 2)!.map((w) => w.w)).toEqual(['x', 'y']);
    const r = realignWords('x y z', old, 2)!;
    expect(r).toHaveLength(3);
    expect(r[2].e).toBeCloseTo(2);
  });
});
