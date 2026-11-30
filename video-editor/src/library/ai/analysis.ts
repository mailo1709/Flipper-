// Lokale „KI“-Analysen ohne Modell-Download: Signalverarbeitung auf Ton und Bild.
// Alles rein funktional (ohne DOM) → per Vitest prüfbar.

// ───────────── Stille erkennen ─────────────
export interface SpeechOpts { thresholdDb?: number; minSilence?: number; pad?: number; minSpeech?: number }

/** Sprach-Abschnitte [Start, Ende] in Sekunden; Stille dazwischen wird übersprungen */
export function speechSegments(x: Float32Array, sr: number, o: SpeechOpts = {}): [number, number][] {
  const hop = Math.round(sr * 0.02); // 20-ms-Fenster
  const n = Math.floor(x.length / hop);
  if (!n) return [];
  const db = new Float32Array(n);
  let maxDb = -120;
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let i = f * hop, z = i + hop; i < z; i++) e += x[i] * x[i];
    db[f] = 10 * Math.log10(e / hop + 1e-12);
    if (db[f] > maxDb) maxDb = db[f];
  }
  // Schwelle relativ zum lautesten Teil (robust gegen unterschiedliche Pegel)
  const thr = Math.max(maxDb + (o.thresholdDb ?? -35), -70);
  const minSil = Math.round((o.minSilence ?? 0.4) / 0.02);
  const minSp = Math.round((o.minSpeech ?? 0.08) / 0.02);
  const pad = o.pad ?? 0.1;
  const segs: [number, number][] = [];
  let start = -1, quiet = 0;
  for (let f = 0; f <= n; f++) {
    const loud = f < n && db[f] > thr;
    if (loud) { if (start < 0) start = f; quiet = 0; }
    else if (start >= 0) {
      quiet++;
      if (quiet >= minSil || f === n) {
        const end = f - quiet + 1;
        if (end - start >= minSp) segs.push([start * 0.02, end * 0.02]);
        start = -1; quiet = 0;
      }
    }
  }
  // Polster + zusammenführen, wenn sich Abschnitte berühren
  const dur = x.length / sr;
  const out: [number, number][] = [];
  for (const [s, e] of segs) {
    const a = Math.max(0, s - pad), b = Math.min(dur, e + pad);
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = b; else out.push([a, b]);
  }
  return out;
}

// ───────────── Beats ─────────────
/** Onset-Hüllkurve (200 Hz) */
export function onsetEnvelope(x: Float32Array, sr: number): { env: Float32Array; rate: number } {
  const hop = Math.round(sr / 200);
  const frames = Math.floor(x.length / hop);
  const e = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let s = 0; for (let i = f * hop, z = i + hop; i < z; i++) s += x[i] * x[i]; e[f] = Math.log1p(Math.sqrt(s / hop) * 100); }
  const on = new Float32Array(frames);
  for (let f = 1; f < frames; f++) on[f] = Math.max(0, e[f] - e[f - 1]);
  return { env: on, rate: sr / hop };
}

/** Beat-Zeitpunkte (s): Raster mit gegebenem Tempo, Phase so gewählt, dass möglichst viele Onsets getroffen werden */
export function beatTimes(x: Float32Array, sr: number, bpm: number): number[] {
  const { env, rate } = onsetEnvelope(x, sr);
  const period = (60 / bpm) * rate;
  let best = 0, bestScore = -1;
  for (let ph = 0; ph < period; ph += 0.5) {
    let s = 0;
    for (let t = ph; t < env.length; t += period) { const i = Math.round(t); s += env[i] + 0.5 * ((env[i - 1] ?? 0) + (env[i + 1] ?? 0)); }
    if (s > bestScore) { bestScore = s; best = ph; }
  }
  const out: number[] = [];
  for (let t = best; t < env.length; t += period) out.push(t / rate);
  return out;
}

/** Neue Clip-Längen, sodass jeder Schnitt auf einem Beat liegt (mind. `minBeats` Beats je Clip) */
export function snapDurationsToBeats(durations: number[], maxDurations: number[], beats: number[], start = 0, minBeats = 1): number[] {
  const out: number[] = [];
  let t = start;
  for (let i = 0; i < durations.length; i++) {
    const want = t + durations[i];
    const cands = beats.filter((b) => b > t + 0.05 && b <= t + maxDurations[i] + 1e-6);
    const enough = cands.filter((_, k) => k + 1 >= minBeats);
    if (!enough.length) { out.push(durations[i]); t += durations[i]; continue; }
    const b = enough.reduce((p, c) => (Math.abs(c - want) < Math.abs(p - want) ? c : p));
    out.push(b - t);
    t = b;
  }
  return out;
}

// ───────────── Szenen ─────────────
/** Unterschied zweier kleiner RGBA-Bilder: Mischung aus Pixel- und Histogramm-Abstand (0..1) */
export function frameDiff(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let pix = 0;
  const ha = new Float32Array(48), hb = new Float32Array(48);
  const n = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    pix += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    for (let c = 0; c < 3; c++) { ha[c * 16 + (a[i + c] >> 4)]++; hb[c * 16 + (b[i + c] >> 4)]++; }
  }
  let hist = 0;
  for (let k = 0; k < 48; k++) hist += Math.abs(ha[k] - hb[k]);
  return 0.5 * (pix / (n * 765)) + 0.5 * (hist / (n * 6));
}

/** Schnittpunkte aus einer Reihe von Bild-Unterschieden (adaptive Schwelle, Mindestabstand) */
export function sceneCuts(diffs: number[], times: number[], o: { sensitivity?: number; minGap?: number } = {}): number[] {
  const k = 3.2 - 2 * (o.sensitivity ?? 0.5); // höhere Empfindlichkeit → niedrigere Schwelle
  const minGap = o.minGap ?? 0.8;
  const cuts: number[] = [];
  for (let i = 0; i < diffs.length; i++) {
    const w = diffs.slice(Math.max(0, i - 8), i).concat(diffs.slice(i + 1, i + 9));
    const mean = w.reduce((a, b) => a + b, 0) / (w.length || 1);
    const sd = Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / (w.length || 1));
    if (diffs[i] > 0.12 && diffs[i] > mean + k * Math.max(sd, 0.02) && (!cuts.length || times[i] - cuts[cuts.length - 1] >= minGap)) cuts.push(times[i]);
  }
  return cuts;
}

// ───────────── Auto-Farbe ─────────────
export interface ColorAdjust { exposure: number; contrast: number; saturation: number; temperature: number }

/** Automatische Korrektur aus Bildpunkten: Graue-Welt-Weißabgleich, Belichtung auf mittleres Grau, Kontrast-Spreizung */
export function autoColor(px: Uint8ClampedArray): ColorAdjust {
  const n = px.length / 4;
  let r = 0, g = 0, b = 0;
  const hist = new Uint32Array(256);
  let satSum = 0;
  for (let i = 0; i < px.length; i += 4) {
    r += px[i]; g += px[i + 1]; b += px[i + 2];
    const l = Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
    hist[l]++;
    const mx = Math.max(px[i], px[i + 1], px[i + 2]), mn = Math.min(px[i], px[i + 1], px[i + 2]);
    satSum += mx ? (mx - mn) / mx : 0;
  }
  r /= n; g /= n; b /= n;
  const pct = (p: number) => { let c = 0; for (let v = 0; v < 256; v++) { c += hist[v]; if (c >= p * n) return v; } return 255; };
  const lo = pct(0.02), hi = pct(0.98), mid = pct(0.5);
  const clamp = (v: number, a: number, z: number) => Math.max(a, Math.min(z, v));
  // Temperatur: Blau-Rot-Ungleichgewicht ausgleichen (Shader: +T → wärmer)
  const temperature = clamp(((b - r) / 255) * 0.9, -0.25, 0.25);
  const exposure = clamp(Math.log2(118 / Math.max(8, mid)) * 0.6, -0.7, 0.7);
  const contrast = clamp(200 / Math.max(60, hi - lo), 0.85, 1.3);
  const sat = satSum / n;
  const saturation = clamp(sat < 0.25 ? 1.25 : sat > 0.6 ? 0.92 : 1.08, 0.8, 1.3);
  return { exposure: +exposure.toFixed(3), contrast: +contrast.toFixed(3), saturation: +saturation.toFixed(3), temperature: +temperature.toFixed(3) };
}

// ───────────── Bewegung verfolgen ─────────────
/** Graustufen-Bild (w×h) */
export interface Gray { w: number; h: number; d: Float32Array }
export function toGray(px: Uint8ClampedArray, w: number, h: number): Gray {
  const d = new Float32Array(w * h);
  for (let i = 0, j = 0; j < d.length; i += 4, j++) d[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  return { w, h, d };
}

/** Findet den Ausschnitt `tpl` (Mitte cx,cy, Halbgröße r) im nächsten Bild per normierter Kreuzkorrelation */
export function trackStep(prev: Gray, next: Gray, cx: number, cy: number, r: number, search: number): { x: number; y: number; score: number } {
  const tpl: number[] = [];
  let tm = 0;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const v = prev.d[clampI(cy + y, prev.h) * prev.w + clampI(cx + x, prev.w)];
    tpl.push(v); tm += v;
  }
  tm /= tpl.length;
  let tv = 0;
  for (const v of tpl) tv += (v - tm) ** 2;
  let best = { x: cx, y: cy, score: -2 };
  for (let dy = -search; dy <= search; dy++) for (let dx = -search; dx <= search; dx++) {
    const ox = cx + dx, oy = cy + dy;
    let m = 0, k = 0;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) m += next.d[clampI(oy + y, next.h) * next.w + clampI(ox + x, next.w)];
    m /= tpl.length;
    let cov = 0, nv = 0;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const v = next.d[clampI(oy + y, next.h) * next.w + clampI(ox + x, next.w)] - m;
      cov += v * (tpl[k++] - tm); nv += v * v;
    }
    const s = cov / Math.sqrt(tv * nv + 1e-6);
    // leichte Bevorzugung kleiner Bewegungen (stabiler bei gleichförmigen Flächen)
    const sc = s - 0.0005 * (dx * dx + dy * dy);
    if (sc > best.score) best = { x: ox, y: oy, score: sc };
  }
  return best;
}
const clampI = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v);
