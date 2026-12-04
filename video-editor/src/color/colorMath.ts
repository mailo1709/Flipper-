// Farbumrechnung für den Farbwähler (HSV ↔ RGB, HEX/CSS lesen und schreiben)

export interface RGBA { r: number; g: number; b: number; a: number } // r/g/b 0..255, a 0..1
export interface HSVA { h: number; s: number; v: number; a: number } // h 0..360, s/v/a 0..1

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hex2 = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

/** Liest #rgb, #rgba, #rrggbb, #rrggbbaa sowie rgb()/rgba(). Unbekanntes → null */
export function parseColor(input: string | undefined | null): RGBA | null {
  if (!input) return null;
  const s = input.trim().toLowerCase();
  let m = /^#?([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? Math.round((n(6) / 255) * 1000) / 1000 : 1 };
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
  if (m) {
    let a = 1;
    if (m[4] !== undefined) a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: clamp(+m[1], 0, 255), g: clamp(+m[2], 0, 255), b: clamp(+m[3], 0, 255), a: clamp(a, 0, 1) };
  }
  return null;
}

/** #rrggbb (deckend) bzw. #rrggbbaa (mit Deckkraft) */
export function toHex(c: RGBA, withAlpha = true): string {
  const base = '#' + hex2(c.r) + hex2(c.g) + hex2(c.b);
  return withAlpha && c.a < 0.999 ? base + hex2(c.a * 255) : base;
}

export function rgbToHsv({ r, g, b, a }: RGBA): HSVA {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d > 1e-9) {
    if (mx === R) h = ((G - B) / d) % 6;
    else if (mx === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: mx === 0 ? 0 : d / mx, v: mx, a };
}

export function hsvToRgb({ h, s, v, a }: HSVA): RGBA {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return { r: Math.round(f(5) * 255), g: Math.round(f(3) * 255), b: Math.round(f(1) * 255), a };
}

/** Kontrastreiche Schrift (schwarz/weiß) auf einer Farbe */
export function readableOn(c: RGBA): '#000000' | '#ffffff' {
  const lin = (x: number) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  return L > 0.4 ? '#000000' : '#ffffff';
}

// ── Zuletzt benutzte Farben (pro Gerät) ──
const KEY = 'seacut.recentColors';
export function recentColors(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 14) : []; } catch { return []; }
}
export function pushRecent(hex: string) {
  const h = hex.toLowerCase();
  const list = [h, ...recentColors().filter((x) => x !== h)].slice(0, 14);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* privat */ }
  return list;
}

// ── HSL (Farbton 0..360, Sättigung/Helligkeit 0..100) ──
export function rgbToHslPct(c: RGBA): [number, number, number] {
  const r = c.r / 255, g = c.g / 255, b = c.b / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-9) return [0, 0, Math.round(l * 100)];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}
export function hslPctToRgb(h: number, s: number, l: number, a = 1): RGBA {
  const S = Math.max(0, Math.min(100, s)) / 100, L = Math.max(0, Math.min(100, l)) / 100, H = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + H / 30) % 12;
  const f = (n: number) => L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255), a };
}

// ── Eigene Farbpaletten (auf diesem Gerät) ──
export interface Palette { name: string; colors: string[] }
const PKEY = 'easycut-palettes';
export function loadPalettes(): Palette[] {
  try {
    const v = JSON.parse(localStorage.getItem(PKEY) || '[]');
    if (Array.isArray(v) && v.length) return v.filter((p) => p && typeof p.name === 'string' && Array.isArray(p.colors));
  } catch { /* privat */ }
  return [{ name: 'Meine Farben', colors: [] }];
}
export function savePalettes(p: Palette[]): Palette[] {
  try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch { /* privat */ }
  return p;
}
/** Farbe in Palette `i` aufnehmen (ohne Doppelte, höchstens 40) */
export function addToPalette(list: Palette[], i: number, hex: string): Palette[] {
  const h = hex.toLowerCase();
  return list.map((p, k) => (k === i ? { ...p, colors: [...p.colors.filter((x) => x !== h), h].slice(-40) } : p));
}
export function removeFromPalette(list: Palette[], i: number, hex: string): Palette[] {
  return list.map((p, k) => (k === i ? { ...p, colors: p.colors.filter((x) => x !== hex.toLowerCase()) } : p));
}
/** Text aus der Zwischenablage als Farbe lesen: #hex, rgb(…), hsl(…) */
export function colorFromText(t: string): RGBA | null {
  const s = t.trim();
  const m = s.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
  if (m) { const a = m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])) : 1; return hslPctToRgb(+m[1], +m[2], +m[3], a); }
  return parseColor(s);
}
