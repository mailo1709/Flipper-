// Format-Rechnungen (ohne Browser testbar)
import { ASPECTS } from '../../types';

/** Seitenverhältnis als kleine ganze Zahlen (z. B. 1080×1620 → „2:3“) */
export function ratioLabel(w: number, h: number): string {
  let best = { p: w, q: h, e: Infinity };
  for (let q = 1; q <= 32; q++) { const p = Math.round((w / h) * q); if (p < 1) continue; const e = Math.abs(p / q - w / h) / (w / h); if (e < best.e - 1e-9 && e < 0.004) best = { p, q, e }; }
  return best.e === Infinity ? `${w}×${h}` : `${best.p}:${best.q}`;
}
export const formatLabel = (w: number, h: number) => ASPECTS.find((a) => a.w === w && a.h === h)?.label ?? ratioLabel(w, h);

/** Eigenes Seitenverhältnis → Pixel (kurze Seite 1080, gerade Zahlen, max. 3840) */
export function formatFromRatio(a: number, b: number): { w: number; h: number } | null {
  if (!(a > 0 && b > 0) || a / b > 4 || b / a > 4) return null;
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  let w = a <= b ? 1080 : even((1080 * a) / b), h = a <= b ? even((1080 * b) / a) : 1080;
  const k = Math.min(1, 3840 / Math.max(w, h)); w = even(w * k); h = even(h * k);
  return { w, h };
}

