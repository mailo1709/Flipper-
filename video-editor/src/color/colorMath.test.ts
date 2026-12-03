import { describe, it, expect } from 'vitest';
import { parseColor, toHex, rgbToHsv, hsvToRgb, readableOn } from './colorMath';

describe('Farben lesen/schreiben', () => {
  it('HEX in allen Längen und rgb()/rgba()', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor('#FF8000')).toEqual({ r: 255, g: 128, b: 0, a: 1 });
    expect(parseColor('#00000080')?.a).toBeCloseTo(0.502, 2);
    expect(parseColor('rgba(220,38,38,0.95)')).toEqual({ r: 220, g: 38, b: 38, a: 0.95 });
    expect(parseColor('rgb(1, 2, 3)')).toEqual({ r: 1, g: 2, b: 3, a: 1 });
    expect(parseColor('quatsch')).toBeNull();
    expect(parseColor('#12345')).toBeNull();
  });
  it('schreibt #rrggbb bzw. #rrggbbaa', () => {
    expect(toHex({ r: 255, g: 128, b: 0, a: 1 })).toBe('#ff8000');
    expect(toHex({ r: 0, g: 0, b: 0, a: 0.5 })).toBe('#00000080');
    expect(toHex({ r: 0, g: 0, b: 0, a: 0.5 }, false)).toBe('#000000');
  });
});

describe('HSV ↔ RGB', () => {
  it('Grundfarben', () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0, a: 1 })).toEqual({ h: 0, s: 1, v: 1, a: 1 });
    expect(rgbToHsv({ r: 0, g: 0, b: 255, a: 1 }).h).toBeCloseTo(240);
    expect(hsvToRgb({ h: 120, s: 1, v: 1, a: 1 })).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(hsvToRgb({ h: 0, s: 0, v: 0.5, a: 0.3 })).toEqual({ r: 128, g: 128, b: 128, a: 0.3 });
  });
  it('hin und zurück für viele Farben', () => {
    for (let i = 0; i < 200; i++) {
      const c = { r: (i * 37) % 256, g: (i * 91) % 256, b: (i * 53) % 256, a: 1 };
      const back = hsvToRgb(rgbToHsv(c));
      expect(Math.abs(back.r - c.r) + Math.abs(back.g - c.g) + Math.abs(back.b - c.b)).toBeLessThanOrEqual(2);
    }
  });
  it('lesbare Schrift auf Farbe', () => {
    expect(readableOn({ r: 255, g: 255, b: 255, a: 1 })).toBe('#000000');
    expect(readableOn({ r: 20, g: 20, b: 20, a: 1 })).toBe('#ffffff');
  });
});
