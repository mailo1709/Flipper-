import { describe, it, expect } from 'vitest';
import { statsOf, merge, top, applyStyle, lookKey } from './memory';
import { emptyProjectData } from '../types';

const clip = (id: string, track: any, extra = {}) => ({ id, track, start: 0, duration: 2, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra }) as any;
const sub = (font: string, color: string) => ({ content: 'x', font, size: 70, color, bold: true, uppercase: true, box: false, y: 0.8 }) as any;

describe('Creator Memory', () => {
  const p1 = { ...emptyProjectData(), clips: [clip('a', 'video', { transitionIn: { type: 'crossfade', duration: 0.5 }, keyframes: [{}] }), clip('b', 'video'), clip('s1', 'text', { autoSub: true, text: sub('Anton', '#fff') }), clip('s2', 'text', { autoSub: true, text: sub('Anton', '#fff') }), clip('m', 'music', { assetId: 'mu' })] };
  const p2 = { ...emptyProjectData(), clips: [clip('c', 'video', { transitionIn: { type: 'crossfade', duration: 0.5 } }), clip('t', 'text', { text: sub('Bebas Neue', '#000') }), clip('d', 'video', { transitionIn: { type: 'glitch', duration: 0.3 } })] };
  it('zählt Vorlieben über Projekte', () => {
    const m = merge([statsOf(p1, () => 'chill'), statsOf(p2)]);
    expect(top(m.transitions)).toEqual([['crossfade', 2], ['glitch', 1]]);
    expect(m.subLooks[lookKey(sub('Anton', '#fff'))]).toBe(1);
    expect(m.moods).toEqual({ chill: 1 });
    expect(m.zoom).toEqual([1, 4]);
  });
  it('gelöschte Einträge bleiben vergessen', () => {
    const m = merge([statsOf(p1), statsOf(p2)], { transitions: ['crossfade'] });
    expect(top(m.transitions)).toEqual([['glitch', 1]]);
  });
  it('wendet den Stil an', () => {
    const m = merge([statsOf(p1), statsOf(p1), statsOf(p2)]);
    const d = JSON.parse(JSON.stringify(p2));
    d.clips.push(clip('s3', 'text', { autoSub: true, text: sub('Inter', '#f00') }));
    const done = applyStyle(d, m);
    expect(d.clips.find((c: any) => c.id === 's3').text).toMatchObject({ font: 'Anton', color: '#fff' });
    expect(d.clips.find((c: any) => c.id === 'd').transitionIn.type).toBe('crossfade');
    expect(done.length).toBe(3);
  });
});
