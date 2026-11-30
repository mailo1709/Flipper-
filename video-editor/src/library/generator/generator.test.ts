import { describe, it, expect, vi } from 'vitest';
vi.mock('../../db/db', () => ({ db: {}, getSetting: async (_k: string, d: unknown) => d, setSetting: async () => {} }));
vi.mock('../../storage/files', () => ({ writeFile: async () => {}, readFile: async () => new Blob(), deleteFile: async () => {} }));
import { maskSpecs, renderMask } from './masks';
import { bgSpecs, renderBackground } from './backgrounds';
import { lookSpecs, lookFn } from './looks';
import { toCube, parseCube } from '../lut';
import { CATALOG, PLAN_50, estimateBytes } from '../../downloads/catalog';

describe('Übergangs-Masken', () => {
  const specs = maskSpecs();
  it('über 800 verschiedene Masken mit eindeutigen IDs und Namen', () => {
    expect(specs.length).toBeGreaterThan(800);
    expect(new Set(specs.map((s) => s.id)).size).toBe(specs.length);
    expect(new Set(specs.map((s) => s.name)).size).toBe(specs.length);
  });
  it('jede Maske nutzt den vollen Bereich schwarz → weiß und ist reproduzierbar', () => {
    for (const s of specs.filter((_, i) => i % 23 === 0)) {
      const m = renderMask(s, 48);
      let lo = 255, hi = 0;
      for (const v of m) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      expect(lo, s.name).toBe(0);
      expect(hi, s.name).toBe(255);
      expect(renderMask(s, 48)).toEqual(m);
    }
  });
  it('Wisch nach rechts: links dunkel, rechts hell', () => {
    const m = renderMask(specs.find((s) => s.name === 'Wisch 0°')!, 32);
    expect(m[16 * 32 + 1]).toBeLessThan(40);
    expect(m[16 * 32 + 30]).toBeGreaterThan(215);
  });
});

describe('Hintergründe', () => {
  const specs = bgSpecs();
  it('über 1.000 Hintergründe in drei Gruppen', () => {
    expect(specs.length).toBeGreaterThan(1000);
    expect(new Set(specs.map((s) => s.sub))).toEqual(new Set(['verlauf', 'textur', 'licht']));
    expect(new Set(specs.map((s) => s.id)).size).toBe(specs.length);
  });
  it('liefert deckende Bilder, keine leeren Flächen', () => {
    for (const s of specs.filter((_, i) => i % 50 === 0)) {
      const px = renderBackground(s, 24, 40);
      let sum = 0, min = 255 * 3, max = 0;
      for (let k = 0; k < px.length; k += 4) { expect(px[k + 3]).toBe(255); const v = px[k] + px[k + 1] + px[k + 2]; sum += v; min = Math.min(min, v); max = Math.max(max, v); }
      expect(sum, s.name).toBeGreaterThan(0);
      if (s.sub === 'verlauf') expect(max - min, s.name).toBeGreaterThan(20);
    }
  });
});

describe('Looks (LUT-Paket)', () => {
  it('540 Varianten, als gültige .cube-Datei lesbar', () => {
    const specs = lookSpecs();
    expect(specs.length).toBe(540);
    const s = specs.find((x) => x.id === 'look-noir-neutral-normal-normal')!;
    const cube = toCube(lookFn(s), s.name, 9);
    const l = parseCube(cube);
    expect(l.size).toBe(9);
    // Noir = Schwarzweiß: R = G ≈ B
    const i = (4 * 81 + 6 * 9 + 2) * 4;
    expect(Math.abs(l.data[i] - l.data[i + 1])).toBeLessThan(3);
  });
});

describe('50-GB-Plan', () => {
  it('alle Plan-Pakete existieren, zusammen 45–50 GB aus dem Netz', () => {
    let bytes = 0;
    for (const [id, t] of Object.entries(PLAN_50)) {
      const p = CATALOG.find((x) => x.id === id);
      expect(p, id).toBeTruthy();
      bytes += estimateBytes(p!, t);
    }
    const gb = bytes / 1024 ** 3;
    expect(gb).toBeGreaterThan(45);
    expect(gb).toBeLessThan(50);
  });
});
