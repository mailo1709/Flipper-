import { describe, expect, it } from 'vitest';
import type { Clip, ProjectData } from '../types';
import { activeFx, effectiveClip, effectiveData, fxCount, removeFx, toggleFx } from './activeFx';

const clip = (p: Partial<Clip> = {}): Clip => ({ id: 'c', track: 'video', start: 0, duration: 3, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...p });

describe('Aktive Effekte', () => {
  const c = clip({ filter: 'noir', filterIntensity: 0.7, effect: 'vhs', keyframes: [{ t: 0, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }], speed: 2, audioFx: { reverb: { mix: 0.3, size: 0.5 } } });
  it('listet alles, was auf dem Clip liegt', () => {
    expect(activeFx(c).map((x) => x.def.id)).toEqual(['filter', 'effect', 'motion', 'audiofx', 'speed']);
    expect(activeFx(clip())).toEqual([]);
    expect(fxCount(c)).toBe(5);
  });
  it('Ausschalten: Effekt wirkt nicht mehr, Einstellung bleibt', () => {
    const x = structuredClone(c);
    toggleFx(x, 'filter'); toggleFx(x, 'audiofx');
    expect(x.filter).toBe('noir');
    const e = effectiveClip(x);
    expect(e.filter).toBeUndefined(); expect(e.filterIntensity).toBeUndefined(); expect(e.audioFx).toBeUndefined();
    expect(e.effect).toBe('vhs');
    expect(fxCount(x)).toBe(3);
    toggleFx(x, 'filter'); toggleFx(x, 'audiofx');
    expect(x.bypass).toBeUndefined();
    expect(effectiveClip(x)).toBe(x);
  });
  it('Tempo lässt sich nicht ausschalten (würde die Länge ändern)', () => {
    const x = structuredClone(c); toggleFx(x, 'speed');
    expect(effectiveClip(x).speed).toBe(2);
  });
  it('Entfernen löscht die Einstellung und den Aus-Zustand', () => {
    const x = structuredClone(c); toggleFx(x, 'effect'); removeFx(x, 'effect'); removeFx(x, 'speed');
    expect(x.effect).toBeUndefined(); expect(x.bypass).toBeUndefined(); expect(x.speed).toBe(1);
  });
  it('Projekt: ohne Aus-Schalter unverändert, sonst zwischengespeichert', () => {
    const d = { clips: [clip(), c] } as ProjectData;
    expect(effectiveData(d)).toBe(d);
    const x = structuredClone(c); toggleFx(x, 'motion');
    const d2 = { clips: [x] } as ProjectData;
    const e1 = effectiveData(d2), e2 = effectiveData(d2);
    expect(e1.clips).toBe(e2.clips); expect(e1.clips[0].keyframes).toBeUndefined();
  });
});
