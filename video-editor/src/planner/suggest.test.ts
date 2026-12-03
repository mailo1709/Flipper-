import { describe, it, expect } from 'vitest';
import { suggestPost, topWords } from './suggest';

const base = { clips: [] } as any;

describe('Beitrags-Vorschläge', () => {
  it('nimmt Story-Titel, ersten Satz, Quellen und Illustrations-Hinweis', () => {
    const d = { ...base, story: { title: 'Die Nacht auf dem Meer', topic: 'geschichte', script: 'Im April 1912 stach die Titanic in See. Die Titanic galt als unsinkbar. Dann kam der Eisberg.', scenes: [{ source: 'https://de.wikipedia.org/wiki/Titanic' }, { illustration: true }] } };
    const s = suggestPost('Neues Projekt', d);
    expect(s.titles[0]).toBe('Die Nacht auf dem Meer');
    expect(s.titles.some((t) => t.startsWith('Im April 1912'))).toBe(true);
    expect(s.caption).toContain('Quellen: de.wikipedia.org');
    expect(s.caption).toContain('Illustrationen');
    expect(s.tags).toContain('titanic');
    expect(s.tags).toContain('geschichte');
    expect(s.tags.length).toBeLessThanOrEqual(8);
    expect(s.titles).not.toContain('Neues Projekt');
  });
  it('nutzt Texte, Untertitel und Medien-Stichwörter, ohne etwas zu erfinden', () => {
    const d = { clips: [
      { start: 0, text: { content: 'Sonnenuntergang auf Deck' } },
      { start: 1, autoSub: true, text: { content: 'Heute sehen wir den schönsten Sonnenuntergang der Reise.' } },
    ] } as any;
    const s = suggestPost('Kreuzfahrt Tag 3', d, [{ tags: ['meer', 'sunset'], aiTags: ['meer'] }]);
    expect(s.titles).toContain('Sonnenuntergang auf Deck');
    expect(s.titles).toContain('Kreuzfahrt Tag 3');
    expect(s.tags).toContain('sonnenuntergang');
    expect(s.tags).toContain('meer');
    expect(s.caption).toBe('Heute sehen wir den schönsten Sonnenuntergang der Reise.');
  });
  it('topWords bevorzugt Substantive', () => {
    expect(topWords('Das Schiff fuhr los. Das Schiff war groß. Alle waren froh.')[0]).toBe('Schiff');
  });
});
