// Übergangs-Masken (Luma-Wipe): Graustufen 0..1 – dunkle Stellen wechseln zuerst zum nächsten Clip.
// Alles wird berechnet, nichts heruntergeladen. Jede Maske hat eine feste ID → erneutes Erzeugen ergibt dasselbe.
import { fbm, vnoise, rng } from './noise';

export interface MaskSpec { id: string; name: string; family: string; params: Record<string, number> }
type Fn = (x: number, y: number, p: Record<string, number>) => number; // x,y in −1..1

const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const rotate = (x: number, y: number, a: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// Abstandsfelder einfacher Formen (≈ 0 in der Mitte, wächst nach außen)
const shapes: Record<string, (x: number, y: number) => number> = {
  kreis: (x, y) => Math.hypot(x, y),
  quadrat: (x, y) => Math.max(Math.abs(x), Math.abs(y)),
  raute: (x, y) => (Math.abs(x) + Math.abs(y)) * 0.75,
  stern: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); return r * (0.8 + 0.25 * Math.cos(5 * a)); },
  herz: (x, y) => { const yy = -y * 1.15 + 0.25, xx = Math.abs(x) * 1.15; return Math.hypot(xx, yy - Math.sqrt(xx) * 0.6) * 0.9; },
  sechseck: (x, y) => { const ax = Math.abs(x), ay = Math.abs(y); return Math.max(ax * 0.866 + ay * 0.5, ay); },
  dreieck: (x, y) => Math.max(Math.abs(x) * 0.866 + y * 0.5, -y) * 1.1,
  kreuz: (x, y) => Math.min(Math.max(Math.abs(x) * 3, Math.abs(y)), Math.max(Math.abs(x), Math.abs(y) * 3)) * 0.6,
  blume: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); return r * (0.85 + 0.2 * Math.cos(6 * a)); },
};
const POS: [string, number, number][] = [['Mitte', 0, 0], ['oben links', -1, -1], ['oben rechts', 1, -1], ['unten links', -1, 1], ['unten rechts', 1, 1], ['oben', 0, -1], ['unten', 0, 1], ['links', -1, 0], ['rechts', 1, 0]];

const F: Record<string, { label: string; fn: Fn }> = {
  linear: { label: 'Wisch', fn: (x, y, p) => { const [rx] = rotate(x, y, -p.angle); return clamp01((rx + 1.42) / 2.84); } },
  linearNoise: { label: 'Wisch rau', fn: (x, y, p) => { const [rx] = rotate(x, y, -p.angle); return clamp01((rx + 1.42) / 2.84 + (fbm(x * 3 + 5, y * 3, p.seed) - 0.5) * 0.35); } },
  shape: { label: 'Form', fn: (x, y, p) => clamp01(Object.values(shapes).at(p.shape)!(x - p.cx, y - p.cy) / (1.6 + Math.hypot(p.cx, p.cy) * 0.6)) },
  shapeRot: { label: 'Form gedreht', fn: (x, y, p) => { const [rx, ry] = rotate(x, y, -p.rot); return clamp01(Object.values(shapes).at(p.shape)!(rx, ry) / 1.6); } },
  mosaic: { label: 'Mosaik', fn: (x, y, p) => { const gx = Math.floor((x + 1) * p.n / 2), gy = Math.floor((y + 1) * p.n / 2); const cx = (gx + 0.5) * 2 / p.n - 1, cy = (gy + 0.5) * 2 / p.n - 1; return clamp01(Math.hypot(cx, cy) / 1.42 * 0.75 + rng(gx * 211 + gy * 977 + p.seed)() * 0.25); } },
  shapeIn: { label: 'Form schließt', fn: (x, y, p) => 1 - clamp01(Object.values(shapes).at(p.shape)!(x, y) / 1.6) },
  clock: { label: 'Uhr', fn: (x, y, p) => { let a = (Math.atan2(x, -y) + Math.PI) / TAU; a = (a + p.start) % 1; return p.dir < 0 ? 1 - a : a; } },
  multiClock: { label: 'Fächer', fn: (x, y, p) => ((((Math.atan2(x, -y) + Math.PI) / TAU) * p.n) % 1) * 0.9 + Math.hypot(x, y) * 0.05 },
  blinds: { label: 'Jalousie', fn: (x, y, p) => { const [rx, ry] = rotate(x, y, -p.angle); void ry; const f = ((rx + 2) * p.n / 2) % 1; return f * 0.85 + ((rx + 1.42) / 2.84) * 0.15; } },
  stripesStagger: { label: 'Streifen versetzt', fn: (x, y, p) => { const [rx, ry] = rotate(x, y, -p.angle); const band = Math.floor((ry + 2) * p.n / 2); const r = rng(band * 31 + p.seed)(); return clamp01((rx + 1.42) / 2.84 * 0.6 + r * 0.4); } },
  checker: { label: 'Kacheln', fn: (x, y, p) => { const gx = Math.floor((x + 1) * p.n / 2), gy = Math.floor((y + 1) * p.n / 2); const r = rng(gx * 7919 + gy * 104729 + p.seed)(); return p.mode === 0 ? ((gx + gy) % 2) * 0.5 + r * 0.5 : r; } },
  checkerSweep: { label: 'Kacheln laufen', fn: (x, y, p) => { const gx = Math.floor((x + 1) * p.n / 2), gy = Math.floor((y + 1) * p.n / 2); const [rx] = rotate((gx / p.n) * 2 - 1, (gy / p.n) * 2 - 1, -p.angle); return clamp01((rx + 1.42) / 2.84 * 0.8 + rng(gx * 13 + gy * 7 + p.seed)() * 0.2); } },
  noise: { label: 'Auflösen', fn: (x, y, p) => fbm(x * p.scale + 9, y * p.scale, p.seed, 4) },
  ink: { label: 'Tinte', fn: (x, y, p) => clamp01(Math.hypot(x - p.cx, y - p.cy) / 2 * 0.55 + fbm(x * 2.5, y * 2.5, p.seed, 6) * 0.45) },
  burn: { label: 'Brand', fn: (x, y, p) => { const [rx] = rotate(x, y, -p.angle); return clamp01((rx + 1.42) / 2.84 * 0.5 + fbm(x * 4, y * 4, p.seed, 6) * 0.5); } },
  spiral: { label: 'Spirale', fn: (x, y, p) => { const r = Math.hypot(x, y), a = (Math.atan2(y, x) + Math.PI) / TAU; return ((a * p.dir + r * p.turns) % 1 + 1) % 1 * 0.8 + clamp01(r / 1.42) * 0.2; } },
  rings: { label: 'Ringe', fn: (x, y, p) => { const r = Math.hypot(x, y); return ((r * p.n) % 1) * 0.7 + clamp01(r / 1.42) * 0.3; } },
  rays: { label: 'Strahlen', fn: (x, y, p) => { const a = (Math.atan2(y, x) + Math.PI) / TAU; return ((a * p.n) % 1) * 0.6 + clamp01(Math.hypot(x, y) / 1.42) * 0.4; } },
  waves: { label: 'Welle', fn: (x, y, p) => { const [rx, ry] = rotate(x, y, -p.angle); return clamp01((rx + 1.42) / 2.84 + Math.sin(ry * p.freq) * p.amp); } },
  zigzag: { label: 'Zickzack', fn: (x, y, p) => { const [rx, ry] = rotate(x, y, -p.angle); const z = Math.abs(((ry * p.freq) % 2 + 2) % 2 - 1) * p.amp; return clamp01((rx + 1.42) / 2.84 + z - p.amp / 2); } },
  dots: { label: 'Punkte', fn: (x, y, p) => { const cx = ((x + 1) * p.n / 2) % 1 - 0.5, cy = ((y + 1) * p.n / 2) % 1 - 0.5; return clamp01(Math.hypot(cx, cy) * 1.41) * 0.75 + clamp01((x + y + 2) / 4) * 0.25; } },
  honeycomb: { label: 'Waben', fn: (x, y, p) => { const s = p.n / 2, qx = x * s, qy = y * s * 1.1547; const r = Math.round(qy), off = (r % 2) * 0.5, c = Math.round(qx - off); const dx = qx - off - c, dy = (qy - r) * 0.866; return clamp01(Math.hypot(dx, dy) * 1.6) * 0.6 + rng((c + 99) * 31 + (r + 99) * 17 + p.seed)() * 0.4; } },
  bricks: { label: 'Mauer', fn: (x, y, p) => { const row = Math.floor((y + 1) * p.n / 2); const col = Math.floor((x + 1) * p.n / 4 + (row % 2) * 0.5); return clamp01(rng(row * 131 + col * 17 + p.seed)() * 0.6 + (row / p.n) * 0.4); } },
  swirl: { label: 'Strudel', fn: (x, y, p) => { const r = Math.hypot(x, y); const [rx] = rotate(x, y, r * p.twist); return clamp01((rx + 1.42) / 2.84); } },
  pixels: { label: 'Pixel', fn: (x, y, p) => { const gx = Math.floor((x + 1) * p.n), gy = Math.floor((y + 1) * p.n); return clamp01(rng(gx * 92821 + gy * 31337 + p.seed)() * 0.7 + clamp01((x + 1) / 2) * 0.3); } },
  bars: { label: 'Balken', fn: (x, y, p) => { const [rx, ry] = rotate(x, y, -p.angle); const band = Math.floor((ry + 2) * p.n / 2); const r = rng(band * 51 + p.seed)(); return clamp01(((rx + 1.42) / 2.84) * 0.25 + r * 0.75); } },
  cross: { label: 'Kreuzblende', fn: (x, y, p) => { const [rx, ry] = rotate(x, y, -p.angle); return clamp01(Math.min(Math.abs(rx), Math.abs(ry)) * 1.2); } },
  split: { label: 'Teilen', fn: (x, y, p) => { const [rx] = rotate(x, y, -p.angle); return clamp01(Math.abs(rx) / 1.42); } },
  splitIn: { label: 'Schließen', fn: (x, y, p) => { const [rx] = rotate(x, y, -p.angle); return 1 - clamp01(Math.abs(rx) / 1.42); } },
  plasma: { label: 'Plasma', fn: (x, y, p) => clamp01(0.5 + 0.25 * Math.sin(x * p.scale + p.seed) + 0.25 * Math.sin((y * p.scale + Math.sin(x * 2) ) * 1.3)) },
  marble: { label: 'Marmor', fn: (x, y, p) => clamp01(0.5 + 0.5 * Math.sin((x + fbm(x * 2, y * 2, p.seed, 5) * p.amp) * p.scale)) },
  cells: { label: 'Zellen', fn: (x, y, p) => { const s = p.n; const gx = Math.floor((x + 1) * s / 2), gy = Math.floor((y + 1) * s / 2); let best = 9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const r = rng((gx + i + 50) * 733 + (gy + j + 50) * 197 + p.seed); const px = (gx + i + r()) * 2 / s - 1, py = (gy + j + r()) * 2 / s - 1; best = Math.min(best, Math.hypot(x - px, y - py)); } return clamp01(best * s * 0.7) * 0.6 + vnoise(gx, gy, p.seed) * 0.4; } },
};

const ANG = (k: number) => (k * Math.PI) / 180;
const DIRS: [string, number][] = [['→', 0], ['↘', 45], ['↓', 90], ['↙', 135], ['←', 180], ['↖', 225], ['↑', 270], ['↗', 315]];
const DIRS16: [string, number][] = Array.from({ length: 24 }, (_, i) => [`${i * 15}°`, i * 15]);

/** Alle Masken des Pakets (Reihenfolge fest) */
export function maskSpecs(): MaskSpec[] {
  const out: MaskSpec[] = [];
  const add = (family: string, name: string, params: Record<string, number>) => out.push({ id: `m-${family}-${out.length.toString(36)}`, name: `${F[family].label} ${name}`.trim(), family, params });
  for (const [n, a] of DIRS16) add('linear', n, { angle: ANG(a) });
  for (const [n, a] of DIRS16) for (const s of [1, 2, 3]) add('linearNoise', `${n} #${s}`, { angle: ANG(a), seed: s * 11 });
  const shapeNames = Object.keys(shapes);
  shapeNames.forEach((sn, si) => { for (const [pn, cx, cy] of POS) add('shape', `${sn} ${pn}`, { shape: si, cx: cx * 0.8, cy: cy * 0.8 }); add('shapeIn', sn, { shape: si }); });
  shapeNames.forEach((sn, si) => { for (const r of [22.5, 45, 67.5]) add('shapeRot', `${sn} ${r}°`, { shape: si, rot: ANG(r) }); });
  for (const n of [6, 10, 16, 24]) for (const seed of [1, 2]) add('mosaic', `${n} #${seed}`, { n, seed });
  for (let st = 0; st < 4; st++) for (const dir of [1, -1]) add('clock', `${['oben', 'rechts', 'unten', 'links'].at(st)} ${dir > 0 ? 'rechts herum' : 'links herum'}`, { start: st * 0.25, dir });
  for (const n of [2, 3, 4, 6, 8, 12]) add('multiClock', `${n}`, { n });
  for (const n of [4, 6, 8, 10, 14, 20, 30]) for (const [dn, a] of DIRS) add('blinds', `${n} ${dn}`, { angle: ANG(a), n });
  for (const n of [6, 10, 16, 24]) for (const [dn, a] of DIRS.slice(0, 4)) for (const seed of [1, 2]) add('stripesStagger', `${n} ${dn} #${seed}`, { angle: ANG(a), n, seed });
  for (const n of [4, 6, 8, 12, 16, 24]) for (const mode of [0, 1]) for (const seed of [1, 2, 3]) add('checker', `${n} ${mode ? 'zufällig' : 'schach'} #${seed}`, { n, mode, seed });
  for (const n of [6, 10, 16, 24, 32]) for (const [dn, a] of DIRS) add('checkerSweep', `${n} ${dn}`, { n, angle: ANG(a), seed: n });
  for (const scale of [1.5, 3, 6, 12, 24]) for (let seed = 1; seed <= 12; seed++) add('noise', `${scale} #${seed}`, { scale, seed });
  for (const [pn, cx, cy] of POS) for (let seed = 1; seed <= 6; seed++) add('ink', `${pn} #${seed}`, { cx: cx * 0.8, cy: cy * 0.8, seed });
  for (const [dn, a] of DIRS) for (let seed = 1; seed <= 6; seed++) add('burn', `${dn} #${seed}`, { angle: ANG(a), seed });
  for (const turns of [0.5, 1, 2, 3, 5]) for (const dir of [1, -1]) add('spiral', `${turns} ${dir > 0 ? '↻' : '↺'}`, { turns, dir });
  for (const n of [2, 3, 5, 8, 12]) add('rings', `${n}`, { n });
  for (const n of [4, 6, 8, 12, 16, 24]) add('rays', `${n}`, { n });
  for (const [dn, a] of DIRS) for (const [freq, amp] of [[4, 0.05], [8, 0.08], [14, 0.04], [3, 0.15]]) add('waves', `${dn} ${freq}`, { angle: ANG(a), freq, amp });
  for (const [dn, a] of DIRS) for (const [freq, amp] of [[6, 0.1], [12, 0.06], [3, 0.2]]) add('zigzag', `${dn} ${freq}`, { angle: ANG(a), freq, amp });
  for (const n of [6, 10, 16, 24, 36]) add('dots', `${n}`, { n });
  for (const n of [6, 10, 16]) for (let seed = 1; seed <= 3; seed++) add('honeycomb', `${n} #${seed}`, { n, seed });
  for (const n of [6, 10, 16, 24]) for (let seed = 1; seed <= 3; seed++) add('bricks', `${n} #${seed}`, { n, seed });
  for (const twist of [-6, -3, -1.5, 1.5, 3, 6]) for (const [, a] of DIRS.slice(0, 2)) add('swirl', `${twist} ${a}°`, { twist, angle: ANG(a) });
  for (const n of [8, 16, 32, 64]) for (let seed = 1; seed <= 3; seed++) add('pixels', `${n} #${seed}`, { n, seed });
  for (const n of [6, 12, 24, 48]) for (const [dn, a] of DIRS.slice(0, 4)) for (const seed of [1, 2]) add('bars', `${n} ${dn} #${seed}`, { angle: ANG(a), n, seed });
  for (const a of [0, 45]) add('cross', `${a}°`, { angle: ANG(a) });
  for (const [dn, a] of DIRS.slice(0, 4)) { add('split', dn, { angle: ANG(a) }); add('splitIn', dn, { angle: ANG(a) }); }
  for (const scale of [2, 4, 7, 11]) for (let seed = 1; seed <= 6; seed++) add('plasma', `${scale} #${seed}`, { scale, seed });
  for (const scale of [3, 6, 10]) for (const amp of [1, 2.5]) for (let seed = 1; seed <= 5; seed++) add('marble', `${scale}/${amp} #${seed}`, { scale, amp, seed });
  for (const n of [4, 6, 10, 16]) for (let seed = 1; seed <= 8; seed++) add('cells', `${n} #${seed}`, { n, seed });
  return out;
}

/** Graustufen-Maske size×size (0..255), mit leichter Normalisierung auf den vollen Bereich */
export function renderMask(spec: MaskSpec, size: number): Uint8ClampedArray {
  const fn = F[spec.family].fn;
  const v = new Float32Array(size * size);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < size; j++) {
    const y = (j + 0.5) / size * 2 - 1;
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size * 2 - 1;
      const m = fn(x, y, spec.params);
      v[j * size + i] = m;
      if (m < lo) lo = m;
      if (m > hi) hi = m;
    }
  }
  const out = new Uint8ClampedArray(size * size);
  const span = hi - lo > 1e-6 ? hi - lo : 1;
  for (let k = 0; k < v.length; k++) out[k] = Math.round(((v[k] - lo) / span) * 255);
  return out;
}
