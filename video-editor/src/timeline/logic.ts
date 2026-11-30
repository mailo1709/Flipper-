// Reine Timeline-Logik (ohne React/DOM) – wird von der UI benutzt und per Vitest getestet.
import type { Clip, ProjectData, TrackKind } from '../types';

export interface SourceInfo { kind: 'audio' | 'image' | 'video' | 'none'; duration?: number }
export type InfoFn = (c: Clip) => SourceInfo;

export const AUDIO_TRACKS: TrackKind[] = ['voice', 'music', 'sfx'];
export const VISUAL_TRACKS: TrackKind[] = ['video', 'overlay'];
const MIN_DUR = 0.1;

export const clipEnd = (c: Clip) => c.start + c.duration;

/** Clips der Hauptspur lückenlos hintereinander (magnetische Spur) */
export function packMainTrack(d: ProjectData) {
  const vids = d.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
  let t = 0;
  for (const c of vids) { c.start = t; t += c.duration; }
}

/** Überlappende Clips einer Spur auf Bahnen verteilen (für die Anzeige) */
export function assignLanes(clips: Clip[]): Map<string, number> {
  const ends: number[] = [];
  const out = new Map<string, number>();
  for (const c of [...clips].sort((a, b) => a.start - b.start)) {
    let l = ends.findIndex((e) => e <= c.start + 0.001);
    if (l < 0) { l = ends.length; ends.push(0); }
    ends[l] = clipEnd(c);
    out.set(c.id, l);
  }
  return out;
}

/** Einrastpunkte: 0, Abspielkopf und alle Clip-Kanten außer dem bewegten Clip */
export function snapPoints(d: ProjectData, playhead: number, excludeId?: string): number[] {
  const pts = [0, playhead];
  for (const c of d.clips) if (c.id !== excludeId) pts.push(c.start, clipEnd(c));
  return pts;
}

/** Nächster Einrastpunkt innerhalb der Toleranz (in Sekunden), sonst t */
export function snap(t: number, points: number[], tolerance: number): { t: number; snapped: boolean } {
  let best = t, bd = tolerance, snapped = false;
  for (const p of points) {
    const dd = Math.abs(p - t);
    if (dd <= bd) { bd = dd; best = p; snapped = true; }
  }
  return { t: best, snapped };
}

export function canMoveToTrack(c: Clip, track: TrackKind, info: SourceInfo): boolean {
  if (track === c.track) return true;
  if (AUDIO_TRACKS.includes(track) && AUDIO_TRACKS.includes(c.track)) return true;
  if (VISUAL_TRACKS.includes(track) && VISUAL_TRACKS.includes(c.track) && info.kind !== 'audio') return true;
  return false;
}

/** Maximale Timeline-Dauer ab inPoint (Länge der Quelle) */
export function maxDuration(c: Clip, info: SourceInfo): number {
  if (info.kind === 'image' || info.kind === 'none' || !info.duration || c.track === 'text' || c.freeze) return 3600;
  return Math.max(MIN_DUR, (info.duration - c.inPoint) / c.speed);
}

/** Clip verschieben (mit Einrasten von Start ODER Ende); liefert, ob eingerastet wurde */
export function moveClip(d: ProjectData, id: string, orig: Clip, dt: number, opts: { points: number[]; tolerance: number; track?: TrackKind; info: SourceInfo }): boolean {
  const c = d.clips.find((x) => x.id === id);
  if (!c) return false;
  let s = Math.max(0, orig.start + dt);
  const a = snap(s, opts.points, opts.tolerance);
  const b = snap(s + orig.duration, opts.points, opts.tolerance);
  let snapped = false;
  if (a.snapped && (!b.snapped || Math.abs(a.t - s) <= Math.abs(b.t - orig.duration - s))) { s = a.t; snapped = true; }
  else if (b.snapped) { s = b.t - orig.duration; snapped = true; }
  c.start = Math.max(0, s);
  if (opts.track && canMoveToTrack(c, opts.track, opts.info)) c.track = opts.track;
  return snapped;
}

/** Startzeiten aller anderen Clips derselben Gruppe (für gemeinsames Verschieben) */
export function groupStarts(d: ProjectData, c: Clip): Record<string, number> {
  const out: Record<string, number> = {};
  if (c.group) for (const x of d.clips) if (x.group === c.group && x.id !== c.id) out[x.id] = x.start;
  return out;
}

/** Gruppenmitglieder um dieselbe Strecke wie den gezogenen Clip verschieben (nie vor 0) */
export function moveGroup(d: ProjectData, id: string, origStart: number, starts: Record<string, number>) {
  const c = d.clips.find((x) => x.id === id);
  const ids = Object.keys(starts);
  if (!c || !ids.length) return;
  const minStart = Math.min(...ids.map((k) => starts[k]));
  let delta = c.start - origStart;
  if (minStart + delta < 0) { delta = -minStart; c.start = origStart + delta; }
  for (const x of d.clips) if (x.id in starts) x.start = starts[x.id] + delta;
}

/** Linken Rand ziehen: Start und inPoint verschieben, Ende bleibt */
export function trimLeft(d: ProjectData, id: string, orig: Clip, dt: number, opts: { points: number[]; tolerance: number; info: SourceInfo }): boolean {
  const c = d.clips.find((x) => x.id === id);
  if (!c) return false;
  const hasSource = opts.info.kind === 'audio' || opts.info.kind === 'video';
  const minDt = hasSource ? -orig.inPoint / orig.speed : -orig.start;
  let ndt = Math.max(minDt, Math.min(orig.duration - MIN_DUR, dt));
  let snapped = false;
  if (c.track !== 'video') {
    const sn = snap(orig.start + ndt, opts.points, opts.tolerance);
    if (sn.snapped) { ndt = Math.max(minDt, Math.min(orig.duration - MIN_DUR, sn.t - orig.start)); snapped = true; }
  }
  c.start = c.track === 'video' ? orig.start : Math.max(0, orig.start + ndt);
  c.inPoint = hasSource ? Math.max(0, orig.inPoint + ndt * orig.speed) : orig.inPoint;
  c.duration = orig.duration - ndt;
  return snapped;
}

/** Rechten Rand ziehen: Dauer ändern, begrenzt durch die Quelllänge */
export function trimRight(d: ProjectData, id: string, orig: Clip, dt: number, opts: { points: number[]; tolerance: number; info: SourceInfo }): boolean {
  const c = d.clips.find((x) => x.id === id);
  if (!c) return false;
  let nd = orig.duration + dt;
  let snapped = false;
  if (c.track !== 'video') {
    const sn = snap(orig.start + nd, opts.points, opts.tolerance);
    if (sn.snapped) { nd = sn.t - orig.start; snapped = true; }
  }
  c.duration = Math.max(MIN_DUR, Math.min(maxDuration(orig, opts.info), nd));
  return snapped;
}

/** Clip an Zeit t teilen; liefert die neue rechte Hälfte (oder null) */
export function splitClip(d: ProjectData, id: string, t: number, newId: string): Clip | null {
  const c = d.clips.find((x) => x.id === id);
  if (!c || t <= c.start + 0.05 || t >= clipEnd(c) - 0.05) return null;
  const leftDur = t - c.start;
  const right: Clip = JSON.parse(JSON.stringify(c));
  right.id = newId;
  right.start = t;
  right.duration = c.duration - leftDur;
  right.inPoint = c.reverse || c.freeze ? c.inPoint : c.inPoint + leftDur * c.speed;
  if (c.reverse && !c.freeze) c.inPoint = c.inPoint + right.duration * c.speed;
  right.fadeIn = 0;
  right.transitionIn = undefined;
  // Keyframes auf beide Hälften aufteilen (Zeiten relativ zum Clip)
  if (c.keyframes?.length) {
    right.keyframes = c.keyframes.filter((k) => k.t >= leftDur).map((k) => ({ ...k, t: k.t - leftDur }));
    c.keyframes = c.keyframes.filter((k) => k.t <= leftDur);
  }
  c.duration = leftDur;
  c.fadeOut = 0;
  d.clips.push(right);
  return right;
}

/** Neuen Clip auf der Hauptspur hinter dem Clip unter t einfügen, Rest nach hinten schieben */
export function insertMain(d: ProjectData, clip: Clip, t: number) {
  const vids = d.clips.filter((c) => c.track === 'video').sort((x, y) => x.start - y.start);
  const under = vids.find((c) => t >= c.start && t < clipEnd(c));
  const insertAt = under ? clipEnd(under) : vids.length ? clipEnd(vids[vids.length - 1]) : 0;
  for (const c of vids) if (c.start >= insertAt - 0.001) c.start += clip.duration;
  clip.start = insertAt;
  d.clips.push(clip);
  packMainTrack(d);
}

/** Zeit ↔ Scroll-Position bei fest stehendem, mittigem Abspielkopf (CapCut-Stil) */
export const timeFromScroll = (scrollLeft: number, zoom: number) => Math.max(0, scrollLeft / zoom);
export const scrollFromTime = (t: number, zoom: number) => t * zoom;

/** Zoom-Stufe begrenzen */
export const clampZoom = (z: number) => Math.max(8, Math.min(400, z));

/** Lineal-Schrittweite, damit Beschriftungen ≥ minPx auseinander liegen */
export function rulerStep(zoom: number, minPx = 64): number {
  return [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * zoom >= minPx) ?? 120;
}
