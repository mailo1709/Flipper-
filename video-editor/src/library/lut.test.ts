import { describe, it, expect, vi } from 'vitest';
vi.mock('../db/db', () => ({ getSetting: async (_k: string, d: any) => d, setSetting: async () => {} }));
vi.mock('../storage/files', () => ({ writeFile: async () => {}, readFile: async () => new Blob(), deleteFile: async () => {} }));
import { parseCube, makeLut, getLut, useLuts } from './lut';

const CUBE = `TITLE "Test Warm"
# Kommentar
LUT_3D_SIZE 2
DOMAIN_MIN 0 0 0
DOMAIN_MAX 1 1 1
0 0 0
1 0 0
0 1 0
1 1 0
0 0 1
1 0 1
0 1 1
1 1 1
`;

describe('3D-LUT', () => {
  it('liest .cube (Titel, Größe, Reihenfolge r zuerst)', () => {
    const l = parseCube(CUBE);
    expect(l.size).toBe(2);
    expect(l.title).toBe('Test Warm');
    expect([...l.data.slice(4, 8)]).toEqual([255, 0, 0, 255]); // Index 1 = r=1
    expect([...l.data.slice(8, 12)]).toEqual([0, 255, 0, 255]);
  });
  it('lehnt kaputte Dateien ab', () => {
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0\n')).toThrow(/unvollständig/);
    expect(() => parseCube('hallo')).toThrow();
    expect(() => parseCube('LUT_1D_SIZE 4\n')).toThrow(/1D/);
  });
  it('makeLut(Identität) bildet Werte auf sich selbst ab', () => {
    const l = makeLut((r, g, b) => [r, g, b], 3);
    const idx = (r: number, g: number, b: number) => ((b * 3 + g) * 3 + r) * 4;
    expect([...l.data.slice(idx(2, 1, 0), idx(2, 1, 0) + 3)]).toEqual([255, 128, 0]);
  });
  it('alle eingebauten Looks lassen sich erzeugen', () => {
    const list = useLuts.getState().list;
    expect(list.length).toBeGreaterThanOrEqual(12);
    for (const l of list) expect(getLut(l.id)?.data.length).toBe(17 ** 3 * 4);
  });
});
