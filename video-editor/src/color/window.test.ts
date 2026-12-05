import { describe, it, expect } from 'vitest';
import { defaultWindow, windowAt, windowWeight, polyDist, gradeAt } from './grade';
import { activeColor } from './looks';
import type { Clip } from '../types';

const A = 9 / 16;
describe('Bereich (Power Window)', () => {
  it('Kreis: innen 1, außen 0, Kante weich, umkehrbar', () => {
    const w = { ...defaultWindow('circle', A), feather: 0.2 };
    expect(windowWeight(w, 0.5, 0.5, A)).toBeCloseTo(1);
    expect(windowWeight(w, 0.02, 0.02, A)).toBeCloseTo(0);
    const edge = windowWeight(w, 0.5 + w.w / 2, 0.5, A);
    expect(edge).toBeGreaterThan(0.3); expect(edge).toBeLessThan(0.7);
    expect(windowWeight({ ...w, invert: true }, 0.5, 0.5, A)).toBeCloseTo(0);
  });
  it('Kreis sieht im Hochformat rund aus (gleich weit nach oben und zur Seite)', () => {
    const w = { ...defaultWindow('circle', A), feather: 0.01 };
    const rx = (w.w / 2) * 1080, ry = (w.h / 2) * 1920;
    expect(rx).toBeCloseTo(ry, 0);
  });
  it('Rechteck mit Drehung', () => {
    const w = { ...defaultWindow('rect', 1), w: 0.6, h: 0.1, feather: 0.01 };
    expect(windowWeight(w, 0.75, 0.5, 1)).toBeCloseTo(1);
    expect(windowWeight({ ...w, rot: 90 }, 0.75, 0.5, 1)).toBeCloseTo(0);
    expect(windowWeight({ ...w, rot: 90 }, 0.5, 0.75, 1)).toBeCloseTo(1);
  });
  it('Verlauf: oben voll, unten nichts', () => {
    const w = { ...defaultWindow('linear', A), feather: 0.5 };
    expect(windowWeight(w, 0.5, 0.05, A)).toBeCloseTo(1);
    expect(windowWeight(w, 0.5, 0.95, A)).toBeCloseTo(0);
  });
  it('Freie Form: Punkt innen/außen, Abstand', () => {
    const sq: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    expect(polyDist(sq, 0, 0)).toBeCloseTo(-1);
    expect(polyDist(sq, 2, 0)).toBeCloseTo(1);
    const w = { ...defaultWindow('free', A), feather: 0.05 };
    expect(w.pts).toHaveLength(6);
    expect(windowWeight(w, 0.5, 0.5, A)).toBeCloseTo(1);
    expect(windowWeight(w, 0.05, 0.05, A)).toBeCloseTo(0);
  });
  it('Verfolgung: Mitte folgt dem Pfad (linear dazwischen, vor/nach festgehalten)', () => {
    const w = { ...defaultWindow('circle', A), path: [{ t: 1, x: 0.2, y: 0.2 }, { t: 2, x: 0.4, y: 0.6 }] };
    expect(windowAt(w, 0)).toMatchObject({ x: 0.2, y: 0.2 });
    expect(windowAt(w, 1.5).x).toBeCloseTo(0.3); expect(windowAt(w, 1.5).y).toBeCloseTo(0.4);
    expect(windowAt(w, 9)).toMatchObject({ x: 0.4, y: 0.6 });
    expect(gradeAt({ window: w }, 1.5)!.window!.x).toBeCloseTo(0.3);
    const plain = { tint: 0.1 };
    expect(gradeAt(plain, 3)).toBe(plain);
  });
  it('Schritt „Bereich“ abschalten = Korrektur wieder überall', () => {
    const c = { id: 'v', track: 'video', start: 0, duration: 3, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, grade: { tint: 0.3, window: defaultWindow('rect', A), bypass: ['fenster'] } } as Clip;
    expect(activeColor(c).grade?.window).toBeUndefined();
    expect(activeColor(c).grade?.tint).toBe(0.3);
  });
});
