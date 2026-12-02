import { describe, it, expect, vi } from 'vitest';
vi.mock('../store/projectStore', () => ({ useProject: { getState: () => ({}) }, saveNow: async () => {} }));
vi.mock('../engine/player', () => ({ togglePlay: () => {}, seek: () => {}, play: () => {}, pause: () => {} }));
vi.mock('../store/actions', () => ({ splitAtPlayhead: () => {}, deleteSelected: () => {}, duplicateSelected: () => {} }));
vi.mock('../store/timelineActions', () => ({}));
vi.mock('../store/editActions', () => ({}));
import { ACTIONS, buildMap, comboOf, prettyCombo } from './keymap';

const ev = (key: string, o: Partial<KeyboardEvent> = {}) => ({ key, code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o }) as KeyboardEvent;

describe('Tastenkürzel', () => {
  it('erkennt Kombinationen (auch ⌥ auf Mac-Tastaturen)', () => {
    expect(comboOf(ev(' '))).toBe('space');
    expect(comboOf(ev('Z', { metaKey: true, shiftKey: true }))).toBe('mod+shift+z');
    expect(comboOf(ev('b', { ctrlKey: true }))).toBe('mod+b');
    expect(comboOf(ev('≈', { altKey: true, code: 'KeyX' }))).toBe('alt+x');
    expect(comboOf(ev('?', { shiftKey: true }))).toBe('?');
    expect(comboOf(ev('ArrowLeft', { shiftKey: true }))).toBe('shift+arrowleft');
    expect(comboOf(ev('Shift', { shiftKey: true }))).toBe('');
  });
  it('zeigt Kombinationen lesbar an', () => {
    expect(prettyCombo('mod+shift+z')).toBe('⌘⇧Z');
    expect(prettyCombo('space')).toBe('Leertaste');
    expect(prettyCombo('shift+backspace')).toBe('⇧⌫');
  });
  it('Standardbelegung ohne Doppelbelegung; eigene Belegung hat Vorrang', () => {
    const all = ACTIONS.flatMap((a) => a.keys);
    expect(new Set(all).size).toBe(all.length);
    const m = buildMap({ split: ['x'] });
    expect(m.get('x')?.id).toBe('split');
    expect(m.get('mod+b')).toBeUndefined();
    expect(buildMap().get('mod+b')?.id).toBe('split');
  });
});
