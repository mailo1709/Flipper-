import { describe, it, expect } from 'vitest';
import { formatFromRatio, ratioLabel, formatLabel } from './formatMath';

describe('Format frei wählbar', () => {
  it('rechnet eigene Seitenverhältnisse in Pixel um (kurze Seite 1080, gerade)', () => {
    expect(formatFromRatio(2, 3)).toEqual({ w: 1080, h: 1620 });
    expect(formatFromRatio(5, 4)).toEqual({ w: 1350, h: 1080 });
    expect(formatFromRatio(1, 1)).toEqual({ w: 1080, h: 1080 });
    expect(formatFromRatio(4, 1)).toEqual({ w: 3840, h: 960 });
    expect(formatFromRatio(5, 1)).toBeNull();
    expect(formatFromRatio(0, 3)).toBeNull();
  });
  it('zeigt das Verhältnis lesbar an', () => {
    expect(ratioLabel(1080, 1620)).toBe('2:3');
    expect(ratioLabel(1350, 1080)).toBe('5:4');
    expect(formatLabel(1080, 1920)).toBe('9:16');
    expect(formatLabel(1620, 1080)).toBe('3:2');
  });
});
