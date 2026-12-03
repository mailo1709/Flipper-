import { describe, expect, it } from 'vitest';
import { findClaims, mainMood, openSources, planStory, shoppingList } from './plan';

const SCRIPT = `Im April 1912 stach die Titanic von Southampton aus in See. An Bord waren 2224 Menschen.

In der Nacht zum 15. April rammte das Schiff einen Eisberg. Plötzlich brach Panik aus.

Doch einige wurden gerettet. Violet Jessop überlebte später sogar noch einen zweiten Schiffsuntergang.`;

describe('Story Factory', () => {
  it('teilt in Szenen, schätzt Zeiten, findet Suchbegriffe', () => {
    const p = planStory(SCRIPT, 'katastrophe', 'Titanic');
    expect(p.scenes).toHaveLength(3);
    expect(p.scenes[0].dur).toBeGreaterThan(3);
    expect(p.scenes[1].search.join(' ')).toMatch(/eisberg|iceberg/);
    expect(p.scenes[1].search).toContain('iceberg (en)');
    expect(p.scenes[1].mood).toBe('spannend');
    expect(p.scenes[1].motion).toBe('punch');
    expect(p.scenes[2].mood).toBe('episch');
    expect(p.scenes[0].transition).toBe('none');
  });
  it('markiert Behauptungen, die eine Quelle brauchen – erfindet nichts', () => {
    expect(findClaims('Im April 1912 stach die Titanic in See.')).toHaveLength(1);
    expect(findClaims('An Bord waren 2224 Menschen.')).toHaveLength(1);
    expect(findClaims('Violet Jessop überlebte.')).toHaveLength(1);
    expect(findClaims('Plötzlich brach Panik aus.')).toHaveLength(0);
    const p = planStory(SCRIPT, 'katastrophe');
    expect(openSources(p).length).toBe(3);
    p.scenes.forEach((s) => (s.source = 'https://de.wikipedia.org/wiki/Titanic_(Schiff)'));
    expect(openSources(p).length).toBe(0);
    expect(p.scenes.every((s) => s.source)).toBe(true);
  });
  it('Musikstimmung und Material-Liste', () => {
    const p = planStory(SCRIPT, 'katastrophe');
    expect(['episch', 'spannend']).toContain(mainMood(p));
    expect(shoppingList(p).split('\n')).toHaveLength(3);
  });
  it('ohne Leerzeilen: je zwei Sätze eine Szene', () => {
    expect(planStory('Eins ist hier. Zwei ist da. Drei kommt. Vier geht.', 'wahr').scenes).toHaveLength(2);
  });
});
