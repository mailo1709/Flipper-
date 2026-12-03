import { describe, it, expect } from 'vitest';
import { cutRange, editTransition, moveTexts } from './copilot';
import { emptyProjectData } from '../types';

const clip = (id: string, track: any, start: number, duration: number, extra = {}) => ({ id, track, start, duration, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra }) as any;
const proj = () => ({ ...emptyProjectData(), clips: [clip('a', 'video', 0, 3), clip('b', 'video', 3, 4, { transitionIn: { type: 'glitch', duration: 0.3 } }), clip('c', 'video', 7, 3, { transitionIn: { type: 'crossfade', duration: 0.5 } }), clip('m', 'music', 0, 10), clip('t', 'text', 4, 2, { text: { y: 0.8 }, autoSub: true })] });

describe('copilot', () => {
  it('schneidet die ersten 5 Sekunden aus allen Spuren', () => {
    const d = proj(); cutRange(d, 0, 5);
    const v = d.clips.filter((c) => c.track === 'video');
    expect(v.map((c) => [c.id, c.start, c.duration, c.inPoint])).toEqual([['b', 0, 2, 2], ['c', 2, 3, 0]]);
    expect(d.clips.find((c) => c.id === 'm')).toMatchObject({ start: 0, duration: 5, inPoint: 5 });
    expect(d.clips.find((c) => c.id === 't')).toMatchObject({ start: 0, duration: 1 });
  });
  it('schneidet die letzten Sekunden', () => {
    const d = proj(); cutRange(d, 8, 10);
    expect(d.clips.find((c) => c.id === 'c')!.duration).toBe(1);
    expect(d.clips.find((c) => c.id === 'm')!.duration).toBe(8);
  });
  it('macht den ersten Übergang weicher, den zweiten härter', () => {
    const d = proj();
    editTransition(d, 1, 'softer');
    expect(d.clips.find((c) => c.id === 'b')!.transitionIn).toEqual({ type: 'crossfade', duration: 0.6 });
    editTransition(d, 2, 'harder');
    expect(d.clips.find((c) => c.id === 'c')!.transitionIn!.duration).toBe(0.25);
    expect(() => editTransition(d, 5, 'remove')).toThrow(/gibt es nicht/);
  });
  it('schiebt Untertitel nach oben', () => {
    const d = proj(); moveTexts(d, -0.06, true);
    expect(d.clips.find((c) => c.id === 't')!.text!.y).toBe(0.74);
  });
});
