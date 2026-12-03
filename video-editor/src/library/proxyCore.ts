// Proxys: Größe und Auswahl (rein, testbar)
import type { Asset } from '../types';

/** Größe der Arbeitskopie: kurze Seite `short` px, gerade Zahlen, nie größer als das Original */
export function proxyDims(w: number, h: number, short = 540): { W: number; H: number } {
  const k = Math.min(1, short / Math.min(w, h));
  const even = (v: number) => Math.max(2, Math.round((v * k) / 2) * 2);
  return { W: even(w), H: even(h) };
}

/** Lohnt sich ein Proxy? (Videos mit kurzer Seite über 720 px) */
export const needsProxy = (a: Pick<Asset, 'kind' | 'width' | 'height' | 'proxyPath'>) => a.kind === 'video' && !a.proxyPath && Math.min(a.width ?? 0, a.height ?? 0) > 720;
