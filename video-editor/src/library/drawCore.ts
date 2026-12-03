// Zeichnen: Strich-Daten und Strichbreite (rein, testbar)
export type Brush = 'pen' | 'marker' | 'neon' | 'eraser';
export interface Stroke { brush: Brush; color: string; size: number; pts: { x: number; y: number; p: number }[] }

/** Breite eines Strichs bei Druck p (0..1): Stift reagiert stark auf Druck, Marker/Radierer kaum */
export function strokeWidth(s: Pick<Stroke, 'brush' | 'size'>, p: number): number {
  const q = Math.max(0, Math.min(1, p));
  if (s.brush === 'pen') return Math.max(1, s.size * (0.25 + 1.5 * q));
  if (s.brush === 'neon') return Math.max(1, s.size * (0.6 + 0.8 * q));
  return s.size * (s.brush === 'marker' ? 2.2 : 2.5);
}
