import { describe, it, expect } from 'vitest';
import { diffProject, mergeScopes } from './editPlan';
import { emptyProjectData } from '../types';

const clip = (id: string, track: any, start: number, duration: number, extra = {}) => ({ id, track, start, duration, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra }) as any;

describe('editPlan', () => {
  const a = { ...emptyProjectData(), clips: [clip('v1', 'video', 0, 5), clip('v2', 'video', 5, 4), clip('m', 'music', 0, 9)] };
  const b = { ...emptyProjectData(), clips: [clip('v1', 'video', 0, 3), clip('m', 'music', 0, 9, { volume: 0.5 }), clip('t', 'text', 0, 2, { text: { content: 'Hallo' } })] };
  it('listet hinzugefügte, entfernte und geänderte Clips', () => {
    const d = diffProject(a, b);
    expect(d.find((c) => c.kind === 'add')?.text).toContain('Hallo');
    expect(d.find((c) => c.kind === 'remove')?.scope).toBe('video');
    expect(d.find((c) => c.scope === 'music')?.text).toContain('100 → 50 %');
    expect(d.find((c) => c.scope === 'video' && c.kind === 'change')?.text).toContain('5,0 → 3,0');
    expect(diffProject(a, a)).toEqual([]);
  });
  it('übernimmt nur gewählte Spuren', () => {
    const m = mergeScopes(a, b, new Set(['music']));
    expect(m.clips.filter((c) => c.track === 'video').map((c) => c.duration)).toEqual([5, 4]);
    expect(m.clips.find((c) => c.track === 'music')!.volume).toBe(0.5);
    expect(m.clips.some((c) => c.track === 'text')).toBe(false);
    expect(diffProject(a, mergeScopes(a, b, new Set(['video', 'music', 'text', 'settings'])))).toEqual(diffProject(a, b));
  });
});
