import { describe, it, expect } from 'vitest';
import { deToEn, rank, normalize, mean } from './semantic';

describe('semantic', () => {
  it('übersetzt den Beispielsatz', () => {
    expect(deToEn('Finde alle Aufnahmen von Autos bei Nacht mit Regen').en).toBe('a photo of cars at night with rain');
    expect(deToEn('Sonnenuntergang am Meer').en).toBe('a photo of sunset at the sea');
    expect(deToEn('Kreuzfahrtschiff im Hafen').unknown).toEqual([]);
    expect(deToEn('Quallen').unknown).toEqual(['quallen']);
  });
  it('rangliste zeigt nur die klar Besten', () => {
    const q = normalize([1, 0, 0]);
    const items = [{ id: 'a', v: normalize([1, 0.2, 0]) }, { id: 'b', v: normalize([0, 1, 0]) }, { id: 'c', v: normalize([1, 0.4, 0]) }];
    expect(rank(q, items, 'image').map((x) => x.id)).toEqual(['a', 'c']);
    expect(rank(q, items, 'image', 40, 'a').map((x) => x.id)).toEqual(['c']);
    expect(mean([[1, 0], [0, 1]])[0]).toBeCloseTo(Math.SQRT1_2);
  });
});
