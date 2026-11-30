import { describe, it, expect } from 'vitest';
import type { Clip, ProjectData } from '../types';
import { emptyProjectData } from '../types';
import * as L from './logic';

const mk = (id: string, track: Clip['track'], start: number, duration: number, extra: Partial<Clip> = {}): Clip =>
  ({ id, track, start, duration, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra });
const proj = (...clips: Clip[]): ProjectData => ({ ...emptyProjectData(), clips });
const IMG: L.SourceInfo = { kind: 'image' };
const VID10: L.SourceInfo = { kind: 'video', duration: 10 };
const AUD: L.SourceInfo = { kind: 'audio', duration: 20 };
const opts = (d: ProjectData, id: string, playhead = 0, info = IMG) => ({ points: L.snapPoints(d, playhead, id), tolerance: 0.2, info });

describe('packMainTrack', () => {
  it('reiht Video-Clips lückenlos in Start-Reihenfolge', () => {
    const d = proj(mk('b', 'video', 5, 2), mk('a', 'video', 1, 3), mk('m', 'music', 4, 9));
    L.packMainTrack(d);
    expect(d.clips.find((c) => c.id === 'a')!.start).toBe(0);
    expect(d.clips.find((c) => c.id === 'b')!.start).toBe(3);
    expect(d.clips.find((c) => c.id === 'm')!.start).toBe(4); // andere Spuren unberührt
  });
});

describe('assignLanes', () => {
  it('legt überlappende Clips auf neue Bahnen, angrenzende auf dieselbe', () => {
    const l = L.assignLanes([mk('a', 'sfx', 0, 2), mk('b', 'sfx', 1, 2), mk('c', 'sfx', 2, 1)]);
    expect(l.get('a')).toBe(0);
    expect(l.get('b')).toBe(1);
    expect(l.get('c')).toBe(0);
  });
});

describe('snap', () => {
  it('rastet innerhalb der Toleranz am nächsten Punkt ein', () => {
    expect(L.snap(2.1, [0, 2, 3], 0.2)).toEqual({ t: 2, snapped: true });
    expect(L.snap(2.5, [0, 2, 3], 0.2)).toEqual({ t: 2.5, snapped: false });
  });
});

describe('moveClip', () => {
  it('rastet mit dem Ende an einer Clipkante ein', () => {
    const d = proj(mk('a', 'sfx', 0, 1), mk('m', 'music', 0, 5));
    const orig = { ...d.clips[0] };
    expect(L.moveClip(d, 'a', orig, 3.9, opts(d, 'a', 0, AUD))).toBe(true);
    expect(d.clips[0].start).toBe(4); // Ende (5) an Musik-Ende
  });
  it('rastet am Abspielkopf ein und geht nie unter 0', () => {
    const d = proj(mk('a', 'text', 2, 1));
    const orig = { ...d.clips[0] };
    L.moveClip(d, 'a', orig, 0.95, opts(d, 'a', 3));
    expect(d.clips[0].start).toBe(3);
    L.moveClip(d, 'a', orig, -9, opts(d, 'a', 3));
    expect(d.clips[0].start).toBe(0);
  });
  it('wechselt nur in kompatible Spuren', () => {
    const d = proj(mk('a', 'sfx', 0, 1));
    const orig = { ...d.clips[0] };
    L.moveClip(d, 'a', orig, 0, { ...opts(d, 'a', 0, AUD), track: 'video' });
    expect(d.clips[0].track).toBe('sfx');
    L.moveClip(d, 'a', orig, 0, { ...opts(d, 'a', 0, AUD), track: 'music' });
    expect(d.clips[0].track).toBe('music');
    expect(L.canMoveToTrack(mk('v', 'video', 0, 1), 'overlay', VID10)).toBe(true);
    expect(L.canMoveToTrack(mk('v', 'video', 0, 1), 'text', VID10)).toBe(false);
  });
});

describe('trim', () => {
  it('linker Rand: verschiebt inPoint, nicht vor Quellanfang', () => {
    const d = proj(mk('a', 'music', 2, 5, { inPoint: 1 }));
    const orig = { ...d.clips[0] };
    L.trimLeft(d, 'a', orig, 0.5, opts(d, 'a', 99, AUD));
    expect(d.clips[0]).toMatchObject({ start: 2.5, inPoint: 1.5, duration: 4.5 });
    L.trimLeft(d, 'a', orig, -5, opts(d, 'a', 99, AUD));
    expect(d.clips[0]).toMatchObject({ start: 1, inPoint: 0, duration: 6 });
  });
  it('rechter Rand: begrenzt durch Quelllänge und Mindestdauer', () => {
    const d = proj(mk('v', 'video', 0, 4, { inPoint: 2 }));
    const orig = { ...d.clips[0] };
    L.trimRight(d, 'v', orig, 50, opts(d, 'v', 0, VID10));
    expect(d.clips[0].duration).toBe(8);
    L.trimRight(d, 'v', orig, -50, opts(d, 'v', 0, VID10));
    expect(d.clips[0].duration).toBeCloseTo(0.1);
  });
  it('berücksichtigt die Geschwindigkeit', () => {
    expect(L.maxDuration(mk('v', 'video', 0, 1, { speed: 2 }), VID10)).toBe(5);
    expect(L.maxDuration(mk('i', 'video', 0, 1), IMG)).toBe(3600);
  });
});

describe('splitClip', () => {
  it('teilt Clip und verschiebt inPoint der rechten Hälfte', () => {
    const d = proj(mk('a', 'video', 0, 4, { inPoint: 1, speed: 2, fadeOut: 1, keyframes: [{ t: 0, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }, { t: 3, x: 0.2, y: 0.5, scale: 1, rotation: 0, opacity: 1 }] }));
    const r = L.splitClip(d, 'a', 1, 'b')!;
    expect(d.clips[0]).toMatchObject({ duration: 1, fadeOut: 0 });
    expect(r).toMatchObject({ start: 1, duration: 3, inPoint: 3 });
    expect(d.clips[0].keyframes).toHaveLength(1);
    expect(r.keyframes![0].t).toBe(2);
  });
  it('teilt nicht direkt an den Rändern', () => {
    const d = proj(mk('a', 'video', 0, 4));
    expect(L.splitClip(d, 'a', 0.01, 'b')).toBeNull();
  });
});

describe('insertMain', () => {
  it('fügt hinter dem Clip unter dem Abspielkopf ein und schiebt den Rest', () => {
    const d = proj(mk('a', 'video', 0, 2), mk('b', 'video', 2, 2));
    L.insertMain(d, mk('n', 'video', 0, 3), 1);
    const order = d.clips.filter((c) => c.track === 'video').sort((x, y) => x.start - y.start).map((c) => `${c.id}@${c.start}`);
    expect(order).toEqual(['a@0', 'n@2', 'b@5']);
  });
});

describe('Scroll ↔ Zeit', () => {
  it('ist umkehrbar und begrenzt', () => {
    expect(L.timeFromScroll(L.scrollFromTime(3.5, 60), 60)).toBe(3.5);
    expect(L.timeFromScroll(-10, 60)).toBe(0);
    expect(L.clampZoom(1000)).toBe(400);
    expect(L.rulerStep(60)).toBe(2);
  });
});

describe('Gruppen & Standbild', () => {
  it('verschiebt Gruppenmitglieder mit und nie vor 0', () => {
    const d = emptyProjectData();
    d.clips = [
      { ...mk('a', 'text', 2, 3), group: 'g' },
      { ...mk('b', 'sfx', 3, 1), group: 'g' },
      mk('c', 'sfx', 3, 1),
    ];
    const starts = L.groupStarts(d, d.clips[0]);
    expect(starts).toEqual({ b: 3 });
    d.clips[0].start = 4;
    L.moveGroup(d, 'a', 2, starts);
    expect(d.clips[1].start).toBe(5);
    expect(d.clips[2].start).toBe(3);
    d.clips[0].start = -1; // Mitglied b würde vor 0 rutschen
    L.moveGroup(d, 'a', 2, { b: 1 });
    expect(d.clips[1].start).toBe(0);
    expect(d.clips[0].start).toBe(1);
  });
  it('teilt ein Standbild ohne den Quellzeitpunkt zu verschieben', () => {
    const d = emptyProjectData();
    d.clips = [{ ...mk('f', 'video', 0, 4), inPoint: 7, freeze: true }];
    const r = L.splitClip(d, 'f', 1.5, 'g')!;
    expect(r.inPoint).toBe(7);
    expect(L.maxDuration(r, { kind: 'video', duration: 8 })).toBe(3600);
  });
});
