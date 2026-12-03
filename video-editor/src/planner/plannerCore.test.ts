import { describe, it, expect } from 'vitest';
import { parseTags, buildPostText, checkPost, duePosts, groupByDay, icsFor, suggestTime, type PlannedPost } from './plannerCore';

const post = (o: Partial<PlannedPost> = {}): PlannedPost => ({ id: 'p1', at: Date.UTC(2026, 11, 24, 18), platforms: ['tiktok'], caption: 'Sonnenuntergang an Deck', tags: ['kreuzfahrt', 'meer'], status: 'planned', createdAt: Date.UTC(2026, 11, 1), ...o });

describe('Planer', () => {
  it('liest Hashtags aus Freitext ohne Doppelte', () => {
    expect(parseTags('#Urlaub, meer  #Meer ##fyp; #a-b')).toEqual(['Urlaub', 'meer', 'fyp', 'ab']);
  });
  it('baut den Post-Text und begrenzt Hashtags je Plattform', () => {
    expect(buildPostText(post())).toBe('Sonnenuntergang an Deck\n\n#kreuzfahrt #meer');
    const many = post({ tags: Array.from({ length: 20 }, (_, i) => 't' + i) });
    expect(buildPostText(many, 'tiktok').match(/#/g)!.length).toBe(10);
  });
  it('warnt bei zu langem Text und Vergangenheit', () => {
    const w = checkPost(post({ caption: 'x'.repeat(2300), at: 0 }), Date.UTC(2026, 0, 1));
    expect(w.some((s) => s.includes('zu lang'))).toBe(true);
    expect(w.some((s) => s.includes('Vergangenheit'))).toBe(true);
    expect(checkPost(post({ platforms: [] }), 0)[0]).toContain('Plattform');
  });
  it('findet fällige Beiträge nur einmal', () => {
    const list = [post(), post({ id: 'p2', at: Date.UTC(2027, 0, 1) }), post({ id: 'p3', status: 'posted' })];
    const now = Date.UTC(2026, 11, 25);
    expect(duePosts(list, now, new Set()).map((p) => p.id)).toEqual(['p1']);
    expect(duePosts(list, now, new Set(['p1']))).toEqual([]);
  });
  it('gruppiert nach Tagen mit Heute/Morgen', () => {
    const now = new Date(2026, 11, 24, 9).getTime();
    const g = groupByDay([post({ at: new Date(2026, 11, 25, 19).getTime() }), post({ id: 'b', at: new Date(2026, 11, 24, 19).getTime() })], now);
    expect(g.map((x) => x.label)).toEqual(['Heute', 'Morgen']);
  });
  it('erstellt einen Kalender-Eintrag mit Erinnerung', () => {
    const s = icsFor(post());
    expect(s).toContain('DTSTART:20261224T180000Z');
    expect(s).toContain('TRIGGER:-PT10M');
    expect(s).toContain('BEGIN:VALARM');
    expect(s).toContain('#kreuzfahrt');
  });
  it('schlägt 19 Uhr vor (morgen, wenn heute schon zu spät)', () => {
    expect(new Date(suggestTime(new Date(2026, 5, 1, 10).getTime())).getHours()).toBe(19);
    expect(new Date(suggestTime(new Date(2026, 5, 1, 20).getTime())).getDate()).toBe(2);
  });
});
