import { describe, expect, it } from 'vitest';
import { parseCommand, resolveRange } from './commands';

describe('KI-Anweisungen (deutsch)', () => {
  it('Länge, Musik, Stil mit Bereich in einem Satz', () => {
    const c = parseCommand('Mach das Video 30 Sekunden lang, tausch die Musik und den Anfang dynamischer');
    expect(c).toEqual([{ k: 'target', sec: 30 }, { k: 'music', op: 'swap' }, { k: 'style', style: 'dynamisch', range: { rel: 'start' } }]);
  });
  it('Szenen verlängern/kürzen', () => {
    expect(parseCommand('Verlängere Szene 3 um 2 Sekunden')).toEqual([{ k: 'scene', idx: 3, delta: 2 }]);
    expect(parseCommand('die letzte Szene kürzer')).toEqual([{ k: 'scene', idx: -1, factor: 0.7 }]);
    expect(parseCommand('diese Szene um eine halbe Sekunde länger')).toEqual([{ k: 'scene', idx: 'current', delta: 0.5 }]);
  });
  it('Musikstimmung, leiser, ohne', () => {
    expect(parseCommand('epischere Musik')).toEqual([{ k: 'music', op: 'mood', mood: 'episch' }]);
    expect(parseCommand('Musik leiser')).toEqual([{ k: 'music', op: 'quieter' }]);
    expect(parseCommand('ohne Musik')).toEqual([{ k: 'music', op: 'remove' }]);
  });
  it('Schalter und Bereiche', () => {
    expect(parseCommand('keine Zooms, Untertitel an')).toEqual([{ k: 'toggle', what: 'zooms', on: false }, { k: 'toggle', what: 'subtitles', on: true }]);
    expect(parseCommand('zwischen 10 und 20 Sekunden ruhiger')).toEqual([{ k: 'style', style: 'ruhig', range: { from: 10, to: 20 } }]);
    expect(resolveRange({ rel: 'end' }, 30)).toEqual([22, 30]);
  });
  it('kürzer ohne Szene = ganzes Video, Titel, Rückgängig', () => {
    expect(parseCommand('kürzer')).toEqual([{ k: 'target', delta: -10 }]);
    expect(parseCommand('Titel: Mein Urlaub')).toEqual([{ k: 'title', text: 'Mein Urlaub' }]);
    expect(parseCommand('mach das rückgängig')).toEqual([{ k: 'undo' }]);
  });
});
