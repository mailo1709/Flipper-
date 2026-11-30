// Hintergründe, Verläufe, Texturen und Lichtelemente – berechnet, ohne Download.
import { fbm, vnoise, rng } from './noise';

export interface BgSpec { id: string; name: string; sub: 'verlauf' | 'textur' | 'licht'; family: string; colors: [number, number, number][]; params: Record<string, number> }

const hex = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// 40 Farbpaletten (je 3 Farben)
const PALETTES: [string, string[]][] = [
  ['Sonnenuntergang', ['#ff5f6d', '#ffc371', '#2a0845']], ['Ozean', ['#0f2027', '#2c5364', '#00c6ff']], ['Lagune', ['#13547a', '#80d0c7', '#e0f7fa']],
  ['Neon', ['#ff00cc', '#333399', '#00e5ff']], ['Wald', ['#134e5e', '#71b280', '#d4fc79']], ['Wüste', ['#c79081', '#dfa579', '#f6d365']],
  ['Nacht', ['#0b0c2a', '#232526', '#414345']], ['Polarlicht', ['#00c9ff', '#92fe9d', '#1a1a40']], ['Lavendel', ['#c471f5', '#fa71cd', '#2b1055']],
  ['Pfirsich', ['#ffecd2', '#fcb69f', '#ff8a65']], ['Minze', ['#43e97b', '#38f9d7', '#0a3d2e']], ['Kirsche', ['#eb3349', '#f45c43', '#330000']],
  ['Gold', ['#f7971e', '#ffd200', '#3a2300']], ['Eis', ['#e0eafc', '#cfdef3', '#5b86e5']], ['Kaffee', ['#3e2723', '#8d6e63', '#d7ccc8']],
  ['Grafit', ['#232526', '#5c5c5c', '#bdc3c7']], ['Himbeere', ['#d4145a', '#fbb03b', '#3f0d12']], ['Galaxie', ['#200122', '#6f0000', '#3a1c71']],
  ['Pastell', ['#a1c4fd', '#c2e9fb', '#fbc2eb']], ['Vulkan', ['#200000', '#ff4e00', '#ec9f05']], ['Smaragd', ['#004d40', '#00bfa5', '#a7ffeb']],
  ['Retro', ['#f857a6', '#ff5858', '#2f0743']], ['Cyber', ['#0f0c29', '#302b63', '#ff2a6d']], ['Morgen', ['#fceabb', '#f8b500', '#ff7e5f']],
  ['Sturm', ['#373b44', '#4286f4', '#1c1c1c']], ['Rose', ['#ee9ca7', '#ffdde1', '#6d2c3a']], ['Matrix', ['#000000', '#0f9b0f', '#b6ff9a']],
  ['Karibik', ['#00b4db', '#0083b0', '#fffbd5']], ['Herbst', ['#8e2de2', '#f12711', '#f5af19']], ['Schiefer', ['#2c3e50', '#4ca1af', '#ecf0f1']],
  ['Blutmond', ['#1f1c18', '#8e0e00', '#ff512f']], ['Bonbon', ['#ff9a9e', '#fad0c4', '#a18cd1']], ['Tiefsee', ['#000428', '#004e92', '#00d2ff']],
  ['Sand', ['#e6dada', '#c9b29b', '#7f6a4f']], ['Limette', ['#a8e063', '#56ab2f', '#1b3a0b']], ['Violett', ['#41295a', '#2f0743', '#e100ff']],
  ['Kupfer', ['#3c1f0f', '#b87333', '#f3c98b']], ['Gletscher', ['#e6f0ff', '#7fb2f0', '#1f3c88']], ['Feuer', ['#f12711', '#f5af19', '#1a0500']],
  ['Mitternacht', ['#141e30', '#243b55', '#7b4397']],
];
const TINTS: [string, string][] = [['weiß', '#f2f0ea'], ['grau', '#8a8a8a'], ['schwarz', '#151515'], ['beige', '#d9c7a3'], ['blau', '#3a5a8c'], ['rot', '#8c2f2f'], ['grün', '#3f6b45'], ['gold', '#b89040'], ['rosa', '#d9a0b0'], ['türkis', '#3a8c86']];

export function bgSpecs(): BgSpec[] {
  const out: BgSpec[] = [];
  const add = (sub: BgSpec['sub'], family: string, name: string, colors: string[], params: Record<string, number> = {}) =>
    out.push({ id: `bg-${family}-${out.length.toString(36)}`, name, sub, family, colors: colors.map(hex), params });
  for (const [pn, c] of PALETTES) {
    for (const a of [0, 45, 90, 135]) add('verlauf', 'lin2', `Verlauf ${pn} ${a}°`, [c[0], c[1]], { angle: (a * Math.PI) / 180 });
    for (const a of [90, 135]) add('verlauf', 'lin3', `Verlauf ${pn} drei Farben ${a}°`, c, { angle: (a * Math.PI) / 180 });
    add('verlauf', 'radial', `Leuchten ${pn} Mitte`, c, { cx: 0, cy: 0 });
    add('verlauf', 'radial', `Leuchten ${pn} oben`, c, { cx: 0, cy: -0.7 });
    add('verlauf', 'conic', `Kegel ${pn}`, c, {});
    for (const seed of [1, 2, 3]) add('verlauf', 'mesh', `Farbwolken ${pn} #${seed}`, c, { seed });
    for (const seed of [1, 2]) add('verlauf', 'aurora', `Polarlicht ${pn} #${seed}`, c, { seed });
    for (const seed of [1, 2]) add('licht', 'bokeh', `Bokeh ${pn} #${seed}`, c, { seed });
    add('licht', 'rays', `Lichtstrahlen ${pn}`, c, { seed: 4 });
    for (const seed of [1, 2]) add('licht', 'leak', `Lichtleck ${pn} #${seed}`, c, { seed });
    add('licht', 'glow', `Glühen ${pn}`, c, {});
  }
  for (const [tn, t] of TINTS) {
    for (const k of [0.08, 0.16, 0.3]) add('textur', 'grain', `Körnung ${tn} ${Math.round(k * 100)}`, [t], { k });
    for (const seed of [1, 2, 3]) add('textur', 'paper', `Papier ${tn} #${seed}`, [t], { seed });
    for (const seed of [1, 2, 3]) add('textur', 'concrete', `Beton ${tn} #${seed}`, [t], { seed });
    for (const seed of [1, 2, 3]) add('textur', 'marble', `Marmor ${tn} #${seed}`, [t], { seed });
    for (const seed of [1, 2]) add('textur', 'wood', `Holz ${tn} #${seed}`, [t], { seed });
    for (const n of [12, 24, 48, 96]) add('textur', 'stripes', `Streifen ${tn} ${n}`, [t], { n });
    for (const n of [20, 40, 80, 140]) add('textur', 'dots', `Punkte ${tn} ${n}`, [t], { n });
    for (const n of [10, 30]) add('textur', 'grid', `Raster ${tn} ${n}`, [t], { n });
    add('textur', 'carbon', `Karbon ${tn}`, [t], {});
  }
  return out;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: number[], b: number[], t: number) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ramp = (c: number[][], t: number) => (c.length < 3 ? mix3(c[0], c[1] ?? c[0], clamp01(t)) : t < 0.5 ? mix3(c[0], c[1], clamp01(t * 2)) : mix3(c[1], c[2], clamp01(t * 2 - 1)));
const shade = (c: number[], k: number) => [c[0] * k, c[1] * k, c[2] * k];

/** RGBA-Bild w×h (Koordinaten x,y in −1..1, Seitenverhältnis beachtet) */
export function renderBackground(spec: BgSpec, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const c = spec.colors, p = spec.params, asp = w / h;
  const r = rng(p.seed ?? 7);
  const blobs = Array.from({ length: 6 }, () => [r() * 2 - 1, r() * 2 - 1, 0.35 + r() * 0.6, Math.floor(r() * 3)]);
  const lights = Array.from({ length: 28 }, () => [r() * 2 - 1, r() * 2 - 1, 0.03 + r() * 0.12, r()]);
  for (let j = 0; j < h; j++) {
    const y = (j + 0.5) / h * 2 - 1;
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w * 2 - 1) * asp;
      let col: number[];
      switch (spec.family) {
        case 'lin2': case 'lin3': { const t = (x * Math.cos(p.angle) + y * Math.sin(p.angle)) / (Math.abs(Math.cos(p.angle)) * asp + Math.abs(Math.sin(p.angle))); col = ramp(c, t * 0.5 + 0.5); break; }
        case 'radial': { const d = Math.hypot(x - p.cx, y - p.cy) / 1.6; col = ramp(c, clamp01(d)); break; }
        case 'conic': { const a = (Math.atan2(y, x) / Math.PI + 1) / 2; col = ramp(c, Math.abs(a * 2 - 1)); break; }
        case 'mesh': { let wsum = 0; col = [0, 0, 0]; for (const b of blobs) { const d = Math.hypot(x - b[0] * asp, y - b[1]); const wgt = Math.exp(-(d * d) / (b[2] * b[2])); const cc = c[b[3]]; col = [col[0] + cc[0] * wgt, col[1] + cc[1] * wgt, col[2] + cc[2] * wgt]; wsum += wgt; } col = wsum > 0 ? shade(col, 1 / wsum) : c[0]; break; }
        case 'aurora': { const n = fbm(x * 1.2, y * 0.6 + 3, p.seed, 5); const band = Math.exp(-Math.pow((y + 0.2 - (n - 0.5) * 1.2) * 3, 2)); col = mix3(shade(c[2], 0.35), ramp(c, n), band); break; }
        case 'bokeh': { col = shade(c[2], 0.25); for (const l of lights) { const d = Math.hypot(x - l[0] * asp, y - l[1]) / (l[2] * 2.2); if (d < 1) { const a = (1 - d * d) * 0.5 * (0.4 + l[3] * 0.6); col = mix3(col, ramp(c, l[3]), a); } } break; }
        case 'rays': { const a = Math.atan2(y + 1.2, x - 0.3 * asp); const s = Math.pow(0.5 + 0.5 * Math.sin(a * 22 + vnoise(a * 8, 0, p.seed) * 4), 6); const fall = Math.exp(-Math.hypot(x, y + 1.2) * 0.9); col = mix3(shade(c[2], 0.2), ramp(c, 0.6), clamp01(s * fall * 1.4 + fall * 0.25)); break; }
        case 'leak': { const n = fbm(x * 0.9 + p.seed, y * 0.9, p.seed, 4); const e = clamp01(1 - Math.hypot(x - asp * (p.seed % 2 ? 0.9 : -0.9), y + 0.6) * 0.7 + (n - 0.5) * 0.6); col = mix3([10, 6, 4], ramp([c[1], c[0], [255, 245, 220]], e), e); break; }
        case 'glow': { const d = Math.hypot(x, y); col = mix3(shade(c[2], 0.15), ramp(c, 0.4), Math.exp(-d * d * 2.2)); break; }
        case 'grain': { const n = vnoise(i * 0.9, j * 0.9, 3) - 0.5; col = shade(c[0], 1 + n * p.k * 2.5); break; }
        case 'paper': { const n = fbm(x * 6, y * 6, p.seed, 6) - 0.5, f = vnoise(i * 0.7, j * 0.7, p.seed) - 0.5; col = shade(c[0], 1 + n * 0.12 + f * 0.06); break; }
        case 'concrete': { const n = fbm(x * 4, y * 4, p.seed, 6) - 0.5, f = vnoise(i * 0.5, j * 0.5, p.seed + 1); col = shade(c[0], 0.9 + n * 0.35 + (f > 0.93 ? -0.25 : 0)); break; }
        case 'marble': { const n = fbm(x * 2, y * 2, p.seed, 6); const v = Math.abs(Math.sin((x + y) * 3 + n * 9)); col = shade(c[0], 0.75 + Math.pow(v, 0.3) * 0.3); break; }
        case 'wood': { const n = fbm(x * 1.5, y * 8, p.seed, 4); const ring = (Math.sin((x * 6 + n * 4) * 3.1) + 1) / 2; col = shade(c[0], 0.65 + ring * 0.3 + (vnoise(i * 0.3, j * 2, p.seed) - 0.5) * 0.1); break; }
        case 'stripes': { const s = Math.sin((x + y) * p.n) > 0 ? 1 : 0.82; col = shade(c[0], s); break; }
        case 'dots': { const g = p.n / 2; const dx = ((x + 3) * g) % 1 - 0.5, dy = ((y + 3) * g) % 1 - 0.5; col = shade(c[0], Math.hypot(dx, dy) < 0.28 ? 0.72 : 1); break; }
        case 'grid': { const g = p.n / 2; const dx = Math.abs(((x + 3) * g) % 1 - 0.5), dy = Math.abs(((y + 3) * g) % 1 - 0.5); col = shade(c[0], dx > 0.46 || dy > 0.46 ? 0.7 : 1); break; }
        case 'carbon': { const g = 40; const cx = Math.floor((x + 3) * g), cy = Math.floor((y + 3) * g); const fx = ((x + 3) * g) % 1, fy = ((y + 3) * g) % 1; const v = (cx + cy) % 2 ? fx : fy; col = shade(c[0], 0.6 + v * 0.35); break; }
        default: col = c[0];
      }
      const k = (j * w + i) * 4;
      out[k] = col[0]; out[k + 1] = col[1]; out[k + 2] = col[2]; out[k + 3] = 255;
    }
  }
  return out;
}
