import { describe, it, expect } from 'vitest';
import { transformAt, upsertKeyframe, curveProgress, sourceTime, rateAt, IDENTITY, SPEED_CURVES } from './motion';

describe('Keyframes', () => {
  const ks = [
    { t: 0, x: 0.2, y: 0.5, scale: 1, rotation: 0, opacity: 1, ease: 'linear' as const },
    { t: 2, x: 0.8, y: 0.5, scale: 2, rotation: 90, opacity: 0, ease: 'linear' as const },
  ];
  it('interpoliert linear zwischen Keyframes und hält Randwerte', () => {
    expect(transformAt({ keyframes: ks }, 1)).toMatchObject({ x: 0.5, scale: 1.5, rotation: 45, opacity: 0.5 });
    expect(transformAt({ keyframes: ks }, -1).x).toBe(0.2);
    expect(transformAt({ keyframes: ks }, 5).x).toBe(0.8);
  });
  it('ohne Keyframes gilt die Basis-Transformation', () => {
    expect(transformAt({}, 3)).toEqual(IDENTITY);
    expect(transformAt({ transform: { ...IDENTITY, scale: 0.4 } }, 3).scale).toBe(0.4);
  });
  it('weiche Kurve (ease) ist in der Mitte gleich, am Rand langsamer', () => {
    const e = ks.map((k) => ({ ...k, ease: 'ease' as const }));
    expect(transformAt({ keyframes: e }, 1).x).toBeCloseTo(0.5);
    expect(transformAt({ keyframes: e }, 0.2).x).toBeLessThan(transformAt({ keyframes: ks }, 0.2).x);
  });
  it('upsert ersetzt Keyframe an gleicher Stelle und sortiert', () => {
    let l = upsertKeyframe(undefined, 1, { ...IDENTITY, x: 0.1 });
    l = upsertKeyframe(l, 0, IDENTITY);
    l = upsertKeyframe(l, 1.01, { ...IDENTITY, x: 0.9 });
    expect(l.map((k) => k.t)).toEqual([0, 1.01]);
    expect(l[1].x).toBe(0.9);
  });
});

describe('Geschwindigkeitskurven & Rückwärts', () => {
  it('Fortschritt ist monoton von 0 bis 1', () => {
    for (const c of SPEED_CURVES) {
      let prev = -1;
      for (let u = 0; u <= 1.0001; u += 0.05) { const f = curveProgress(c.id, u); expect(f).toBeGreaterThanOrEqual(prev - 1e-9); prev = f; }
      expect(curveProgress(c.id, 0)).toBeCloseTo(0);
      expect(curveProgress(c.id, 1)).toBeCloseTo(1);
    }
  });
  it('„Schneller“ verbraucht am Anfang weniger Material', () => {
    expect(curveProgress('rampup', 0.5)).toBeLessThan(0.5);
    expect(curveProgress('rampdown', 0.5)).toBeGreaterThan(0.5);
  });
  it('Quellzeit: konstant, rückwärts, mit Tempo', () => {
    const c = { start: 10, duration: 4, inPoint: 2, speed: 1 };
    expect(sourceTime(c, 11)).toBeCloseTo(3);
    expect(sourceTime({ ...c, reverse: true }, 11)).toBeCloseTo(5);
    expect(sourceTime({ ...c, speed: 2 }, 11)).toBeCloseTo(4);
    expect(sourceTime({ ...c, reverse: true }, 10)).toBeCloseTo(5.999);
  });
  it('Abspielrate: Mittelwert entspricht dem eingestellten Tempo', () => {
    let sum = 0; const n = 200;
    for (let i = 0; i < n; i++) sum += rateAt({ speed: 1.5, speedCurve: 'bullet' }, (i + 0.5) / n);
    expect(sum / n).toBeCloseTo(1.5, 1);
  });
});
