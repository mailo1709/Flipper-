import { describe, it, expect } from 'vitest';
import { searchCommands as sc, COMMAND_INFO as COMMANDS } from './commandList';
const searchCommands = (q: string) => sc(q, COMMANDS);
import { quickTools, groupedTools, priorityFor } from '../components/editor/toolGroups';
import type { Clip } from '../types';

describe('Suche „Wohin willst du?“', () => {
  const first = (q: string) => searchCommands(q)[0]?.id;
  it('findet Werkzeuge über Namen und Alltagswörter', () => {
    expect(first('Farbe')).toBe('clip-color');
    expect(first('mischpult')).toBe('p-mixer');
    expect(first('zeitlupe')).toBe('clip-speed');
    expect(first('greenscreen')).toBe('clip-chroma');
    expect(first('untertitel')).toBe('subs');
    expect(first('Lautstärke')).toBe('clip-volume');
    expect(first('exportieren')).toBe('export');
    expect(first('hall')).toBe('clip-audiofx');
  });
  it('Umlaute egal, mehrere Wörter müssen alle passen, leer = alles', () => {
    expect(first('uebergaenge')).toBeUndefined(); // „ue“ ist kein ü – aber „ubergange“ ohne Punkte passt
    expect(first('ubergange')).toBe('p-transitions');
    expect(searchCommands('text stil')[0].id).toBe('clip-textstyle');
    expect(searchCommands('').length).toBe(COMMANDS.length);
    expect(searchCommands('xyzquatsch')).toEqual([]);
  });
});

describe('Werkzeug-Leiste', () => {
  const c = (p: Partial<Clip>): Clip => ({ id: 'a', track: 'video', start: 0, duration: 3, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...p });
  const tools = ['clip-basic', 'clip-volume', 'clip-speed', 'clip-filter', 'clip-motion', 'clip-transition', 'clip-color', 'clip-effect', 'clip-ai', 'copy', 'xyz'].map((id) => ({ id, icon: '', label: id }));
  it('zeigt die wichtigsten je Clip-Art', () => {
    expect(quickTools(c({}), 'video', tools, 3).map((t) => t.id)).toEqual(['clip-filter', 'clip-speed', 'clip-volume']);
    expect(priorityFor(c({ track: 'music' }), 'audio')[0]).toBe('clip-volume');
  });
  it('„Alle“ gruppiert alles, Unbekanntes unter „Mehr“', () => {
    const g = groupedTools(tools);
    expect(g.flatMap((x) => x.tools).length).toBe(tools.length);
    expect(g.at(-1)!.label).toBe('Mehr');
    expect(g.find((x) => x.id === 'look')!.tools.map((t) => t.id)).toEqual(['clip-filter', 'clip-color', 'clip-effect', 'clip-transition']);
  });
});
