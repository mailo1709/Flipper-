// KI-Werkzeuge (lokal): Stille entfernen, Szenen teilen, Beat-Sync, Auto-Farbe, Bewegung verfolgen
import type { Clip, Keyframe } from '../types';
import { uid } from '../types';
import { useProject } from './projectStore';
import { windowAt } from '../color/grade';
import { packMainTrack, splitClip, clipEnd } from '../timeline/logic';
import { getAsset } from '../engine/assets';
import { maxDurationFor } from './actions';
import { speechSegments, beatTimes, snapDurationsToBeats, frameDiff, sceneCuts, autoColor, toGray, trackStep } from '../library/ai/analysis';
import { monoSamples, sampleFrames } from '../library/ai/sources';
import { estimateBpm } from '../library/bpm';
import { transformAt, IDENTITY } from '../engine/motion';

type Progress = (p: number, label: string) => void;
const proj = () => useProject.getState();

/** Stille in Sprache/Video-Ton herausschneiden; nachfolgende Clips rücken auf */
export async function removeSilence(c: Clip, o: { thresholdDb?: number; minSilence?: number } = {}, onP?: Progress): Promise<number> {
  const a = getAsset(c.assetId);
  if (!a) throw new Error('Quelle fehlt');
  onP?.(0.1, 'Ton wird analysiert …');
  const { x, sr } = await monoSamples(a);
  const segs = speechSegments(x, sr, o);
  const from = c.inPoint, to = c.inPoint + c.duration * c.speed;
  const parts = segs.map(([s, e]) => [Math.max(s, from), Math.min(e, to)] as [number, number]).filter(([s, e]) => e - s > 0.05);
  if (!parts.length) throw new Error('Kein Ton erkannt – ist der Clip stumm?');
  const kept = parts.reduce((t, [s, e]) => t + (e - s) / c.speed, 0);
  const removed = c.duration - kept;
  if (removed < 0.1) return 0;
  const clips: Clip[] = [];
  let t = c.start;
  parts.forEach(([s, e], i) => {
    const d = (e - s) / c.speed;
    clips.push({ ...JSON.parse(JSON.stringify(c)), id: i === 0 ? c.id : uid(), start: t, duration: d, inPoint: s, fadeIn: i === 0 ? c.fadeIn : 0.02, fadeOut: i === parts.length - 1 ? c.fadeOut : 0.02, transitionIn: i === 0 ? c.transitionIn : undefined, keyframes: undefined, volumeKeys: undefined });
    t += d;
  });
  proj().commit((d) => {
    const end = clipEnd(c);
    d.clips = d.clips.filter((x) => x.id !== c.id);
    // Auf derselben Spur alles dahinter nach vorne ziehen (Lücke schließen)
    if (c.track !== 'video') for (const x of d.clips) if (x.track === c.track && x.start >= end - 0.001) x.start -= removed;
    d.clips.push(...clips);
    if (c.track === 'video') packMainTrack(d);
  });
  onP?.(1, 'Fertig');
  return removed;
}

/** Video an Szenenwechseln teilen */
export async function splitScenes(c: Clip, sensitivity = 0.5, onP?: Progress): Promise<number> {
  const a = getAsset(c.assetId);
  if (!a || a.kind !== 'video') throw new Error('Nur für Videos');
  const from = c.inPoint, to = c.inPoint + c.duration * c.speed;
  const step = Math.max(0.1, Math.min(0.25, (to - from) / 400));
  const times: number[] = [];
  for (let t = from; t <= to; t += step) times.push(t);
  const frames = await sampleFrames(a, times, 48, (p) => onP?.(p * 0.9, 'Bilder werden verglichen …'));
  const diffs = frames.map((f, i) => (i ? frameDiff(frames[i - 1].px, f.px) : 0));
  const cuts = sceneCuts(diffs, times, { sensitivity, minGap: 0.7 });
  const tl = cuts.map((s) => c.start + (s - c.inPoint) / c.speed).filter((t) => t > c.start + 0.3 && t < clipEnd(c) - 0.3);
  if (!tl.length) return 0;
  proj().commit((d) => {
    let id = c.id;
    for (const t of tl) { const r = splitClip(d, id, t, uid()); if (r) id = r.id; }
  });
  return tl.length;
}

/** Clips der Hauptspur so kürzen/verlängern, dass jeder Schnitt auf einem Beat der Musik liegt */
export async function beatSync(onP?: Progress, minBeats = 1): Promise<number> {
  const st = proj();
  const d = st.project!.data;
  const sel = d.clips.find((x) => x.id === st.selectedId);
  const music = sel?.track === 'music' ? sel : d.clips.filter((x) => x.track === 'music').sort((p, q) => p.start - q.start)[0];
  if (!music) throw new Error('Erst Musik hinzufügen');
  const a = getAsset(music.assetId);
  if (!a) throw new Error('Musik-Datei fehlt');
  onP?.(0.2, 'Beats werden gesucht …');
  const { x, sr } = await monoSamples(a);
  const bpm = a.bpm ?? estimateBpm(x, sr);
  if (!bpm) throw new Error('Kein klarer Takt erkannt');
  const beats = beatTimes(x, sr, bpm).map((s) => music.start + (s - music.inPoint) / music.speed).filter((t) => t >= music.start && t <= clipEnd(music) + 0.01);
  const mains = d.clips.filter((x) => x.track === 'video').sort((p, q) => p.start - q.start);
  if (!mains.length) throw new Error('Keine Clips auf der Hauptspur');
  const dur = snapDurationsToBeats(mains.map((m) => m.duration), mains.map((m) => maxDurationFor(m)), beats, mains[0].start, minBeats);
  st.commit((dd) => {
    mains.forEach((m, i) => { const y = dd.clips.find((z) => z.id === m.id); if (y) { y.duration = dur[i]; y.fadeOut = Math.min(y.fadeOut, dur[i] / 2); y.fadeIn = Math.min(y.fadeIn, dur[i] / 2); } });
    packMainTrack(dd);
  });
  return Math.round(bpm);
}

/** Auto-Farbe: Korrektur aus 3 Bildern des Clips */
export async function autoColorClip(c: Clip): Promise<Clip['adjust']> {
  const a = getAsset(c.assetId);
  if (!a || a.kind === 'audio') throw new Error('Nur für Bilder und Videos');
  const len = c.duration * c.speed;
  const frames = await sampleFrames(a, [0.15, 0.5, 0.85].map((f) => c.inPoint + f * len), 96);
  const all = new Uint8ClampedArray(frames.reduce((n, f) => n + f.px.length, 0));
  let o = 0;
  for (const f of frames) { all.set(f.px, o); o += f.px.length; }
  const adj = autoColor(all);
  proj().commit((d) => { const y = d.clips.find((z) => z.id === c.id); if (y) y.adjust = adj; });
  return adj;
}

/**
 * Einen Bildpunkt im Video `src` von Projektzeit `start` bis `end` verfolgen (10 Positionen pro Sekunde).
 * Ein- und Ausgabe in Bildkoordinaten des Projekts (0..1, oben links).
 */
export async function trackPoint(src: Clip, start: number, end: number, p0: { x: number; y: number }, onP?: Progress): Promise<{ t: number; x: number; y: number }[]> {
  const d = proj().project!.data;
  const a = getAsset(src.assetId);
  if (!a || a.kind !== 'video') throw new Error('Hier liegt kein Video zum Verfolgen');
  const W = 160;
  const times: number[] = [];
  for (let t = start; t <= end + 1e-6; t += 0.1) times.push(src.inPoint + (t - src.start) * src.speed);
  const frames = await sampleFrames(a, times, W, (p) => onP?.(p * 0.8, 'Video wird gelesen …'));
  if (!frames.length) throw new Error('Keine Bilder');
  const H = frames[0].h;
  const ra = W / H, ro = d.width / d.height;
  const contain = src.fit === 'contain';
  const fx = contain ? (ra > ro ? 1 : ra / ro) : (ra > ro ? ro / ra : 1);
  const fy = contain ? (ra > ro ? ro / ra : 1) : (ra > ro ? 1 : ra / ro);
  // sichtbarer Anteil des Videos = fx/fy (Füllen) bzw. Video schrumpft um fx/fy (Einpassen)
  const toU = (x: number) => (contain ? 0.5 + (x - 0.5) / fx : 0.5 + (x - 0.5) * fx);
  const toV = (y: number) => (contain ? 0.5 + (y - 0.5) / fy : 0.5 + (y - 0.5) * fy);
  const fromU = (u: number) => (contain ? 0.5 + (u - 0.5) * fx : 0.5 + (u - 0.5) / fx);
  const fromV = (v: number) => (contain ? 0.5 + (v - 0.5) * fy : 0.5 + (v - 0.5) / fy);
  let cx = Math.round(toU(p0.x) * W), cy = Math.round(toV(p0.y) * H);
  const r = Math.max(5, Math.round(W * 0.05)), search = Math.max(6, Math.round(W * 0.06));
  const out = [{ t: start, x: p0.x, y: p0.y }];
  let prev = toGray(frames[0].px, W, H);
  let lost = 0;
  for (let i = 1; i < frames.length; i++) {
    const next = toGray(frames[i].px, W, H);
    const m = trackStep(prev, next, cx, cy, r, search);
    if (m.score < 0.35) { lost++; if (lost > 5) break; }
    else { lost = 0; cx = m.x; cy = m.y; }
    prev = next;
    out.push({ t: start + i * 0.1, x: +fromU(cx / W).toFixed(4), y: +fromV(cy / H).toFixed(4) });
    onP?.(0.8 + (0.2 * i) / frames.length, 'Verfolge …');
  }
  return out;
}

/**
 * Bewegung verfolgen: Der Ziel-Clip (Overlay/Sticker/Text) folgt dem Bildinhalt unter seiner
 * aktuellen Position im darunterliegenden Video. Ergebnis: Positions-Keyframes (10 pro Sekunde).
 */
export async function trackMotion(target: Clip, onP?: Progress): Promise<number> {
  const st = proj();
  const d = st.project!.data;
  const start = Math.max(target.start, st.time >= target.start && st.time < clipEnd(target) ? st.time : target.start);
  const src = d.clips.find((x) => x.track === 'video' && x.id !== target.id && start >= x.start && start < clipEnd(x));
  const a = getAsset(src?.assetId);
  if (!src || !a || a.kind !== 'video') throw new Error('Unter dem Clip liegt kein Video zum Verfolgen');
  const end = Math.min(clipEnd(target), clipEnd(src));
  const local0 = start - target.start;
  const p0 = target.text && !target.keyframes?.length ? { x: target.text.x, y: target.text.y } : transformAt(target, local0);
  const base = target.keyframes?.length ? transformAt(target, local0) : (target.transform ?? IDENTITY);
  const pts = await trackPoint(src, start, end, p0, onP);
  const keys: Keyframe[] = pts.map((p) => ({ ...base, x: p.x, y: p.y, t: +(p.t - target.start).toFixed(3) }));
  st.commit((dd) => {
    const y = dd.clips.find((z) => z.id === target.id);
    if (!y) return;
    // vorhandene Keyframes im verfolgten Bereich ersetzen
    const t0 = keys[0].t, t1 = keys[keys.length - 1].t;
    y.keyframes = [...(y.keyframes ?? []).filter((k) => k.t < t0 - 0.01 || k.t > t1 + 0.01), ...keys].sort((p, q) => p.t - q.t);
  });
  return keys.length;
}

/** Bereich (Power Window) folgt dem Bildinhalt unter seiner Mitte – ab der Abspielposition bis Clip-Ende */
export async function trackWindow(c: Clip, onP?: Progress): Promise<number> {
  const st = proj();
  const w = c.grade?.window;
  if (!w) throw new Error('Zuerst einen Bereich anlegen');
  const d = st.project!.data;
  const start = st.time >= c.start && st.time < clipEnd(c) - 0.2 ? st.time : c.start;
  const src = c.track === 'video' || c.track === 'overlay' ? c : d.clips.find((x) => x.track === 'video' && start >= x.start && start < clipEnd(x));
  if (!src) throw new Error('Hier liegt kein Video zum Verfolgen');
  const p0 = windowAt(w, start - c.start);
  const pts = await trackPoint(src, start, Math.min(clipEnd(c), clipEnd(src)), { x: p0.x, y: p0.y }, onP);
  const path = pts.map((p) => ({ t: +(p.t - c.start).toFixed(3), x: p.x, y: p.y }));
  st.commit((dd) => {
    const y = dd.clips.find((z) => z.id === c.id);
    if (!y?.grade?.window) return;
    const t0 = path[0].t;
    y.grade.window.path = [...(y.grade.window.path ?? []).filter((k) => k.t < t0 - 0.01), ...path];
  });
  return path.length;
}
