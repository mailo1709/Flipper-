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

describe('Timeline-Copilot', () => {
  it('versteht die neuen Anweisungen', () => {
    expect(parseCommand('Kürze die ersten fünf Sekunden')).toEqual([{ k: 'cut', side: 'start', sec: 5 }]);
    expect(parseCommand('Schneide die letzten 2,5 Sekunden weg')).toEqual([{ k: 'cut', side: 'end', sec: 2.5 }]);
    expect(parseCommand('Setze den zweiten Übergang weicher')).toEqual([{ k: 'trans', idx: 2, op: 'softer' }]);
    expect(parseCommand('Übergänge knackiger')).toEqual([{ k: 'trans', idx: 'all', op: 'harder' }]);
    expect(parseCommand('Entferne den letzten Übergang')).toEqual([{ k: 'trans', idx: -1, op: 'remove' }]);
    expect(parseCommand('Keine Übergänge')).toEqual([{ k: 'toggle', what: 'transitions', on: false }]);
    expect(parseCommand('Verschiebe die Untertitel etwas nach oben')).toEqual([{ k: 'textpos', dy: -0.05, subs: true }]);
    expect(parseCommand('Entferne alle längeren Pausen')).toEqual([{ k: 'pauses' }]);
    expect(parseCommand('Mach die Szene dynamischer')).toEqual([{ k: 'style', style: 'dynamisch', range: { rel: 'current' } }]);
    const v = parseCommand('Erstelle eine zweite Version mit schnellerem Schnitt');
    expect(v[0]).toEqual({ k: 'version' });
    expect(v[1]).toMatchObject({ k: 'style', style: 'dynamisch' });
    expect(parseCommand('Nur die Musik leiser')).toEqual([{ k: 'only', scopes: ['music'] }, { k: 'music', op: 'quieter' }]);
    expect(parseCommand('nur die musik')).toEqual([]);
  });
});
