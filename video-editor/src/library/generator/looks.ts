// LUT-Paket: Varianten der eingebauten Looks (Wärme × Kontrast × Sättigung) als echte .cube-Dateien
import { BUILTIN } from '../lut';

export interface LookSpec { id: string; name: string; group: string; base: string; temp: number; con: number; sat: number }
const TEMPS: [string, number][] = [['kalt', -0.06], ['kühl', -0.03], ['neutral', 0], ['warm', 0.03], ['heiß', 0.06]];
const CONS: [string, number][] = [['weich', 0.8], ['normal', 1], ['knackig', 1.25]];
const SATS: [string, number][] = [['blass', 0.75], ['normal', 1], ['kräftig', 1.3]];

export function lookSpecs(): LookSpec[] {
  const out: LookSpec[] = [];
  for (const b of BUILTIN) for (const [tn, temp] of TEMPS) for (const [cn, con] of CONS) for (const [sn, sat] of SATS)
    out.push({ id: `look-${b.id}-${tn}-${cn}-${sn}`, name: `${b.name} · ${tn} · ${cn} · ${sn}`, group: b.name, base: b.id, temp, con, sat });
  return out;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
export function lookFn(s: LookSpec): (r: number, g: number, b: number) => [number, number, number] {
  const base = BUILTIN.find((x) => x.id === s.base)!.fn;
  return (r, g, b) => {
    let [x, y, z] = base(r, g, b);
    x += s.temp; z -= s.temp; y += s.temp * 0.2;
    x = (x - 0.5) * s.con + 0.5; y = (y - 0.5) * s.con + 0.5; z = (z - 0.5) * s.con + 0.5;
    const l = 0.2126 * x + 0.7152 * y + 0.0722 * z;
    return [clamp(l + (x - l) * s.sat), clamp(l + (y - l) * s.sat), clamp(l + (z - l) * s.sat)];
  };
}
