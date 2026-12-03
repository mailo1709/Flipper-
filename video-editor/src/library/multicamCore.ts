// Multicam: Winkel per Ton synchronisieren, Schnittliste → normale Clips (rein, testbar)
import type { Clip } from '../types';
import { uid } from '../types';

/** Lautstärke-Hüllkurve: RMS je Fenster (Standard 10 ms) */
export function envelope(samples: Float32Array, sampleRate: number, rate = 100): Float32Array {
  const win = Math.max(1, Math.round(sampleRate / rate));
  const n = Math.floor(samples.length / win);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * win; j < (i + 1) * win; j++) s += samples[j] * samples[j];
    out[i] = Math.sqrt(s / win);
  }
  return out;
}

/** Einsätze betonen (Anstieg der Lautstärke), Mittelwert weg – robust gegen unterschiedliche Mikrofone */
export function onsets(env: Float32Array): Float32Array {
  const out = new Float32Array(env.length);
  let m = 0;
  for (let i = 1; i < env.length; i++) { out[i] = Math.max(0, env[i] - env[i - 1]); m += out[i]; }
  m /= Math.max(1, env.length);
  let sd = 0;
  for (let i = 0; i < out.length; i++) { out[i] -= m; sd += out[i] * out[i]; }
  sd = Math.sqrt(sd / Math.max(1, out.length)) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= sd;
  return out;
}

// Radix-2-FFT (in place)
function fft(re: Float64Array, im: Float64Array, inv = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inv ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/**
 * Versatz von b gegenüber a (in Hüllkurven-Schritten): Ereignis bei a[i] steht in b bei i − lag.
 * Kreuzkorrelation per FFT; maxLag begrenzt die Suche. Liefert auch die Güte (0..1).
 */
export function bestLag(a: Float32Array, b: Float32Array, maxLag: number): { lag: number; score: number } {
  let n = 1;
  while (n < a.length + b.length) n <<= 1;
  const ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n);
  ar.set(a); br.set(b);
  fft(ar, ai); fft(br, bi);
  // A · conj(B)
  for (let i = 0; i < n; i++) { const r = ar[i] * br[i] + ai[i] * bi[i], im = ai[i] * br[i] - ar[i] * bi[i]; ar[i] = r; ai[i] = im; }
  fft(ar, ai, true);
  let best = -Infinity, lag = 0, second = -Infinity;
  // Nur echte Überlappungen prüfen (sonst „läuft“ die zyklische Korrelation über den Rand)
  const lo = Math.max(-maxLag, -(b.length - 1)), hi = Math.min(maxLag, a.length - 1);
  for (let l = lo; l <= hi; l++) {
    const v = ar[(l + n) % n];
    if (v > best) { second = best; best = v; lag = l; } else if (v > second) second = v;
  }
  const norm = Math.sqrt(a.reduce((s, x) => s + x * x, 0) * b.reduce((s, x) => s + x * x, 0)) || 1;
  return { lag, score: Math.max(0, Math.min(1, best / norm)) };
}

/**
 * Versatz jedes Winkels gegenüber Winkel 0 in Sekunden: Quellzeit_w = Zeit_0 + offset_w
 * (positiv = Winkel w hat früher zu filmen begonnen)
 */
export function syncOffsets(envs: Float32Array[], rate = 100, maxSeconds = 120): { offsets: number[]; scores: number[] } {
  const ref = onsets(envs[0]);
  const offsets = [0], scores = [1];
  for (let i = 1; i < envs.length; i++) {
    const { lag, score } = bestLag(onsets(envs[i]), ref, Math.round(maxSeconds * rate));
    offsets.push(lag / rate); scores.push(score);
  }
  return { offsets, scores };
}

export interface Angle { assetId: string; offset: number; duration: number }
export interface Cut { t: number; angle: number } // t = Zeit auf der gemeinsamen Achse (Winkel 0), ab Start

/** Gemeinsamer Bereich, in dem Winkel 0 läuft (auf Achse von Winkel 0) */
export function commonRange(angles: Angle[]): { start: number; end: number } {
  return { start: 0, end: angles[0].duration };
}

/** Deckt Winkel w die Zeit t (Achse Winkel 0) ab? */
const covers = (a: Angle, t: number) => t + a.offset >= 0 && t + a.offset < a.duration - 0.05;

/** Schnittliste aufräumen: sortiert, doppelte entfernt, sehr kurze Schnitte (< minLen) zusammengefasst */
export function normalizeCuts(cuts: Cut[], end: number, minLen = 0.4): Cut[] {
  const s = [...cuts].filter((c) => c.t >= 0 && c.t < end).sort((a, b) => a.t - b.t);
  const out: Cut[] = [];
  for (const c of s) {
    const last = out[out.length - 1];
    if (last && c.t - last.t < minLen) { last.angle = c.angle; continue; }
    if (last && last.angle === c.angle) continue;
    out.push({ ...c });
  }
  if (!out.length) return [{ t: 0, angle: 0 }];
  out[0].t = 0; // der erste Winkel gilt ab dem Anfang
  return out;
}

/** Automatischer Schnitt „wer spricht“: jeweils der lauteste Winkel, mindestens `minShot` Sekunden */
export function autoCuts(envs: Float32Array[], angles: Angle[], rate = 100, minShot = 2): Cut[] {
  const end = angles[0].duration;
  const cuts: Cut[] = [];
  let cur = -1, since = -Infinity;
  for (let t = 0; t < end; t += 0.5) {
    let best = -1, bv = -1;
    angles.forEach((a, w) => {
      if (!covers(a, t)) return;
      // mittlere Lautstärke der nächsten Sekunde
      const i0 = Math.floor((t + a.offset) * rate), i1 = Math.min(envs[w].length, i0 + rate);
      let s = 0; for (let i = Math.max(0, i0); i < i1; i++) s += envs[w][i];
      const v = s / Math.max(1, i1 - i0);
      if (v > bv * 1.15 || best < 0) { best = w; bv = v; }
    });
    if (best >= 0 && best !== cur && t - since >= minShot) { cuts.push({ t, angle: best }); cur = best; since = t; }
  }
  return normalizeCuts(cuts, end);
}

/**
 * Normale Clips aus der Schnittliste: Bild-Segmente (stumm) auf der Hauptspur + durchgehender Ton eines Winkels.
 * Fehlt einem Winkel an einer Stelle Material, wird ein anderer genommen.
 */
export function buildMulticam(angles: Angle[], cuts: Cut[], audioAngle: number, at: number): { video: Clip[]; audio: Clip } {
  const end = angles[0].duration;
  const cs = normalizeCuts(cuts, end);
  const video: Clip[] = [];
  for (let i = 0; i < cs.length; i++) {
    const t0 = cs[i].t, t1 = i + 1 < cs.length ? cs[i + 1].t : end;
    if (t1 - t0 < 0.05) continue;
    let w = cs[i].angle;
    if (!covers(angles[w], t0)) w = angles.findIndex((a) => covers(a, t0));
    if (w < 0) continue;
    const a = angles[w];
    const dur = Math.min(t1, a.duration - a.offset) - t0;
    if (dur < 0.05) continue;
    video.push({ id: uid(), track: 'video', start: at + t0, duration: Math.round(dur * 1000) / 1000, assetId: a.assetId, inPoint: Math.round((t0 + a.offset) * 1000) / 1000, speed: 1, volume: 0, fadeIn: 0, fadeOut: 0, fit: 'cover', filter: 'none', kenBurns: 'none' });
  }
  const A = angles[audioAngle] ?? angles[0];
  const aStart = Math.max(0, -A.offset);
  const audio: Clip = { id: uid(), track: 'voice', start: at + aStart, duration: Math.round((Math.min(end, A.duration - A.offset) - aStart) * 1000) / 1000, assetId: A.assetId, inPoint: Math.max(0, A.offset), speed: 1, volume: 1, fadeIn: 0, fadeOut: 0 };
  return { video, audio };
}
