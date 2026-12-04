import { describe, it, expect } from 'vitest';
import type { Clip } from '../types';
import { LOOKS, lookToFile, parseLookFile, pickColor, activeColor, STEPS } from './looks';
import { isNeutralGrade } from './grade';
import { applyPresetTo } from '../library/userLibCore';

const v = (extra: Partial<Clip> = {}): Clip => ({ id: 'v', track: 'video', start: 0, duration: 4, assetId: 'a', inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra });

describe('Looks', () => {
  it('10 eingebaute Looks, alle mit echter Wirkung und gültigen Werten', () => {
    expect(LOOKS).toHaveLength(10);
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(10);
    for (const l of LOOKS) {
      expect(!!l.data.adjust || !isNeutralGrade(l.data.grade)).toBe(true);
      for (const h of l.data.grade?.hsl ?? []) expect(h).toHaveLength(3);
      if (l.data.grade?.hsl) expect(l.data.grade.hsl).toHaveLength(8);
      const w = [l.data.grade?.lift, l.data.grade?.gain].filter(Boolean);
      for (const x of w) expect(Math.hypot(x!.x, x!.y)).toBeLessThanOrEqual(1);
    }
  });
  it('Look anwenden ersetzt alte Farbe vollständig', () => {
    const c = v({ filter: 'vintage', grade: { hue: 0.3 } });
    const out = applyPresetTo(c, { groups: ['color'], data: LOOKS[0].data, duration: 0 });
    expect(out.filter).toBeUndefined();
    expect(out.grade?.hue).toBeUndefined();
    expect(out.grade?.lift).toEqual(LOOKS[0].data.grade!.lift);
  });
  it('Datei: hin und zurück, ohne Bypass, fremde Felder werden ignoriert', () => {
    const c = v({ adjust: { exposure: 0.1, contrast: 1.1, saturation: 1, temperature: 0 }, grade: { tint: 0.2, bypass: ['basis'] }, effect: 'glitch' } as any);
    const txt = lookToFile('Abend', pickColor(c));
    const r = parseLookFile(txt);
    expect(typeof r).not.toBe('string');
    if (typeof r === 'string') return;
    expect(r.name).toBe('Abend');
    expect(r.data.grade).toEqual({ tint: 0.2 });
    expect((r.data as any).effect).toBeUndefined();
  });
  it('Datei: Unsinn wird mit Meldung abgelehnt', () => {
    expect(parseLookFile('kein json')).toMatch(/kein/i);
    expect(parseLookFile('{"type":"anders","data":{}}')).toMatch(/kein easyCut/);
    expect(parseLookFile('{"type":"easycut-look","version":1,"name":"x","data":{"adjust":{"exposure":"viel"}}}')).toMatch(/ungültig/);
    expect(parseLookFile('{"type":"easycut-look","version":1,"name":"x","data":{}}')).toMatch(/leer/);
  });
  it('Schritte ausschalten: nur beim Zeichnen weg, Einstellung bleibt', () => {
    const c = v({ filter: 'vintage', lut: 'teal', adjust: { exposure: 0.2, contrast: 1, saturation: 1, temperature: 0 }, grade: { lift: { x: 0.3, y: 0, l: 0 }, curves: { m: [[0, 0.1], [1, 1]] }, tint: 0.2, bypass: ['raeder', 'look'] } });
    expect(STEPS.filter((s) => s.has(c)).map((s) => s.id)).toEqual(['basis', 'raeder', 'kurven', 'look']);
    const a = activeColor(c);
    expect(a.grade?.lift).toBeUndefined();
    expect(a.filter).toBeUndefined();
    expect(a.lut).toBeUndefined();
    expect(a.grade?.curves).toBeDefined();
    expect(a.adjust?.exposure).toBe(0.2);
    expect(c.grade?.lift).toBeDefined();
    expect(activeColor(v())).toEqual(v());
  });
});
