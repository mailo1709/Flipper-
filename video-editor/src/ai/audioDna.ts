// Audio DNA: Aufbau eines Songs erkennen (Abschnitte, Aufbau, Drops) – rein lokal, ohne Modell.
// Grundlage ist der Lautstärkeverlauf; Grenzen werden auf Takte gelegt, wenn ein Tempo bekannt ist.
// Alles hier ist rein rechnerisch (testbar); das Original wird nie verändert.

export type SectionKind = 'intro' | 'ruhig' | 'mittel' | 'aufbau' | 'drop' | 'hoch' | 'outro';
export interface Section { start: number; end: number; kind: SectionKind; energy: number }
export interface MusicDna {
  duration: number;
  bpm?: number;
  beats: number[];
  /** Taktanfänge (alle 4 Beats) bzw. 2-s-Raster ohne Tempo */
  bars: number[];
  /** Lautstärkeverlauf 0..1, `rate` Werte pro Sekunde */
  energy: Float32Array;
  rate: number;
  sections: Section[];
  drops: number[];
}

export const KIND_LABEL: Record<SectionKind, string> = {
  intro: 'Intro', ruhig: 'Ruhig', mittel: 'Strophe', aufbau: 'Aufbau', drop: 'Drop', hoch: 'Refrain', outro: 'Outro',
};

/** Lautstärkeverlauf (RMS in dB), auf 0..1 normiert (5.–95. Perzentil) */
export function energyCurve(x: Float32Array, sr: number, rate = 10): Float32Array {
  const hop = Math.max(1, Math.round(sr / rate));
  const n = Math.floor(x.length / hop);
  const out = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    for (let i = f * hop, z = i + hop; i < z; i++) s += x[i] * x[i];
    out[f] = 10 * Math.log10(s / hop + 1e-9);
  }
  if (!n) return out;
  const sorted = Array.from(out).sort((a, b) => a - b);
  const lo = sorted[Math.floor(n * 0.05)], hi = sorted[Math.min(n - 1, Math.floor(n * 0.95))];
  const span = Math.max(3, hi - lo); // < 3 dB Unterschied = praktisch gleich laut
  for (let f = 0; f < n; f++) out[f] = Math.max(0, Math.min(1, (out[f] - lo) / span));
  return out;
}

function meanRange(e: Float32Array, rate: number, a: number, b: number): number {
  const i0 = Math.max(0, Math.floor(a * rate)), i1 = Math.min(e.length, Math.max(i0 + 1, Math.ceil(b * rate)));
  let s = 0;
  for (let i = i0; i < i1; i++) s += e[i];
  return i1 > i0 ? s / (i1 - i0) : 0;
}

/** Taktraster: jeder 4. Beat, sonst alle 2 s */
export function barGrid(duration: number, beats: number[]): number[] {
  if (beats.length >= 8) {
    const out = beats.filter((_, i) => i % 4 === 0);
    if (out[0] > 0.05) out.unshift(0);
    return out;
  }
  const out: number[] = [];
  for (let t = 0; t < duration - 0.5; t += 2) out.push(t);
  return out;
}

/** Song analysieren. `beats` aus der vorhandenen Beat-Erkennung (leer = ohne Tempo). */
export function analyzeDna(energy: Float32Array, rate: number, beats: number[] = [], bpm?: number): MusicDna {
  const duration = energy.length / rate;
  const bars = barGrid(duration, beats);
  const barE = bars.map((b, i) => meanRange(energy, rate, b, bars[i + 1] ?? duration));
  const barLen = bars.length > 1 ? (bars[bars.length - 1] - bars[0]) / (bars.length - 1) : 2;
  const minGap = Math.max(2, Math.ceil(6 / Math.max(0.5, barLen))); // Abschnitte ≥ ~6 s
  // Neuheit: Mittel der nächsten 2 Takte minus Mittel der letzten 2 Takte
  const nov = bars.map((_, i) => {
    if (i < 1 || i > bars.length - 2) return 0;
    const prev = (barE[i - 1] + (barE[i - 2] ?? barE[i - 1])) / 2;
    const next = (barE[i] + (barE[i + 1] ?? barE[i])) / 2;
    return next - prev;
  });
  const bounds: number[] = [0];
  const cand = nov.map((v, i) => ({ v: Math.abs(v), i })).filter((c) => c.v >= 0.15 && c.i > 0)
    .filter((c) => Math.abs(nov[c.i]) >= Math.abs(nov[c.i - 1] ?? 0) && Math.abs(nov[c.i]) >= Math.abs(nov[c.i + 1] ?? 0))
    .sort((a, b) => b.v - a.v);
  for (const c of cand) if (bounds.every((j) => Math.abs(j - c.i) >= minGap) && bars.length - c.i >= Math.min(minGap, 2)) bounds.push(c.i);
  bounds.sort((a, b) => a - b);

  const sections: Section[] = bounds.map((bi, k) => {
    const start = bars[bi], end = k + 1 < bounds.length ? bars[bounds[k + 1]] : duration;
    return { start, end, kind: 'mittel' as SectionKind, energy: +meanRange(energy, rate, start, end).toFixed(3) };
  });
  // Einordnen
  const drops: number[] = [];
  sections.forEach((s, k) => {
    const jump = k > 0 ? nov[bounds[k]] : 0;
    if (k > 0 && jump >= 0.25 && s.energy >= 0.55) { s.kind = 'drop'; drops.push(s.start); }
    else if (s.energy >= 0.62) s.kind = 'hoch';
    else if (s.energy < 0.4) s.kind = 'ruhig';
  });
  sections.forEach((s, k) => {
    const next = sections[k + 1];
    if (next?.kind === 'drop' && s.kind !== 'drop') {
      const mid = (s.start + s.end) / 2;
      const rising = meanRange(energy, rate, mid, s.end) > meanRange(energy, rate, s.start, mid) + 0.05;
      if (rising || s.energy < next.energy - 0.2) s.kind = 'aufbau';
    }
  });
  if (sections.length > 1) {
    const f = sections[0], l = sections[sections.length - 1];
    if (f.kind === 'ruhig' || (f.kind === 'mittel' && f.energy < sections[1].energy - 0.15)) f.kind = 'intro';
    if (l.kind === 'ruhig' || (l.kind === 'mittel' && l.energy < sections[sections.length - 2].energy - 0.15)) l.kind = 'outro';
  }
  return { duration, bpm, beats, bars, energy, rate, sections, drops };
}

/** Bester zusammenhängender Ausschnitt mit Länge ≤ target: Start auf Takt/Abschnitt, möglichst mit Drop im ersten Drittel. */
export function fitWindow(dna: MusicDna, target: number): { start: number; end: number; fadeOut: number } {
  const D = dna.duration;
  if (target >= D - 0.05) return { start: 0, end: D, fadeOut: 0 };
  const secStarts = new Set(dna.sections.map((s) => s.start));
  const secEnds = dna.sections.map((s) => s.end);
  const starts = [...new Set([0, ...dna.bars, ...secStarts])].filter((s) => s + target <= D + 1e-6 || s === 0).sort((a, b) => a - b);
  let best = { start: 0, end: Math.min(D, target), score: -Infinity };
  for (const s of starts) {
    const lim = Math.min(D, s + target);
    // Ende auf einen Taktanfang ≤ lim (nicht zu weit vorher), sonst genau lim
    const barEnd = [...dna.bars, D].filter((b) => b <= lim + 1e-6 && b >= lim - Math.max(2.5, target * 0.12)).pop();
    const e = barEnd ?? lim;
    const len = e - s;
    let score = len / target; // so lang wie möglich
    const inside = dna.drops.filter((d) => d > s + 0.5 && d < e - 2);
    if (inside.length) score += 2 + (1 - Math.min(1, Math.abs((inside[0] - s) / len - 0.3) * 2));
    else if (dna.drops.some((d) => Math.abs(d - s) < 0.3)) score += 1.5; // startet direkt mit dem Drop
    if (secStarts.has(s)) score += 0.6;
    if (secEnds.some((x) => Math.abs(x - e) < 0.3)) score += 0.6;
    if (s === 0) score += 0.3;
    score += 0.5 * meanRange(dna.energy, dna.rate, s, e); // lieber kräftige Teile
    if (score > best.score) best = { start: s, end: e, score };
  }
  const end = +best.end.toFixed(3);
  const clean = Math.abs(end - D) < 0.05 || secEnds.some((x) => Math.abs(x - end) < 0.3);
  return { start: +best.start.toFixed(3), end, fadeOut: clean ? 0.3 : 1.2 };
}

/** Gute Schnittpunkte (Songzeit) im Bereich [from, to]: im Drop/Refrain häufiger, in ruhigen Teilen seltener. */
export function cutPoints(dna: MusicDna, from: number, to: number): number[] {
  const out: number[] = [];
  const grid = dna.beats.length >= 8 ? dna.beats : dna.bars;
  const perBar = dna.beats.length >= 8 ? 4 : 1;
  for (const s of dna.sections) {
    const step = s.kind === 'drop' || s.kind === 'hoch' ? Math.max(1, perBar / 2) : s.kind === 'mittel' || s.kind === 'aufbau' ? perBar : perBar * 2;
    const idx = grid.map((t, i) => [t, i] as const).filter(([t]) => t >= s.start - 1e-6 && t < s.end - 1e-6);
    if (!idx.length) continue;
    const first = idx[0][1];
    for (const [t, i] of idx) if ((i - first) % step === 0 && t > from + 0.05 && t <= to + 1e-6) out.push(t);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

export type SfxKind = 'riser' | 'impact' | 'whoosh';
/** Soundeffekt-Vorschläge (Songzeit): Riser endet am Drop, Treffer auf dem Drop, Whoosh an anderen Abschnittswechseln. */
export function sfxPoints(dna: MusicDna, from: number, to: number): { t: number; kind: SfxKind }[] {
  const out: { t: number; kind: SfxKind }[] = [];
  for (const d of dna.drops) if (d > from + 0.5 && d < to - 0.3) { out.push({ t: d, kind: 'riser' }, { t: d, kind: 'impact' }); }
  for (const s of dna.sections.slice(1)) if (!dna.drops.includes(s.start) && s.start > from + 0.5 && s.start < to - 0.3) out.push({ t: s.start, kind: 'whoosh' });
  return out.sort((a, b) => a.t - b.t);
}
