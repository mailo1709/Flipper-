// Bearbeitungsaktionen (alle mit Undo)
import { useProject, projectDuration } from './projectStore';
import type { Asset, Clip, ProjectData, TextStyle, TrackKind, Transition } from '../types';
import { uid } from '../types';
import { putAsset, getAsset } from '../engine/assets';
import { defaultText, ensureFont } from '../engine/text';
import { toast } from './uiStore';

export function trackForAsset(a: Asset): TrackKind {
  if (a.category === 'music') return 'music';
  if (a.category === 'sfx') return 'sfx';
  if (a.category === 'voice') return 'voice';
  if (a.category === 'overlay') return 'overlay';
  if (a.kind === 'audio') return 'music';
  return 'video';
}

export function baseClip(track: TrackKind, start: number, duration: number, extra: Partial<Clip> = {}): Clip {
  return { id: uid(), track, start, duration, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra };
}

/** Clips auf der Hauptspur lückenlos aneinanderreihen (magnetische Spur) */
export function packMainTrack(d: ProjectData) {
  const vids = d.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
  let t = 0;
  for (const c of vids) { c.start = t; t += c.duration; }
}

export function addAsset(a: Asset, opts: { track?: TrackKind; at?: number } = {}) {
  putAsset(a);
  const st = useProject.getState();
  if (!st.project) return;
  const track = opts.track ?? trackForAsset(a);
  // Erste Musik startet am Anfang, alles andere am Abspielkopf
  const firstMusic = track === 'music' && !st.project.data.clips.some((c) => c.track === 'music');
  const t = opts.at ?? (firstMusic ? 0 : st.time);
  let duration = a.kind === 'image' ? 3 : Math.max(0.2, a.duration || 3);
  const clip = baseClip(track, t, duration, { assetId: a.id });
  if (a.kind !== 'audio') { clip.fit = 'cover'; clip.filter = 'none'; clip.kenBurns = a.kind === 'image' && track === 'video' ? 'zoomin' : 'none'; }
  if (a.kind === 'video') clip.volume = 1;
  if (track === 'overlay') { clip.blend = 'screen'; clip.opacity = 0.8; clip.duration = Math.min(duration, Math.max(3, projectDuration(st.project.data) - t)); }
  if (track === 'music') { clip.volume = 0.6; clip.fadeIn = 0.5; clip.fadeOut = 1.5; }
  st.commit((d) => {
    if (track === 'video') {
      // Am Abspielkopf einfügen: hinter dem Clip unter dem Kopf, Rest nach hinten schieben
      const vids = d.clips.filter((c) => c.track === 'video').sort((x, y) => x.start - y.start);
      const under = vids.find((c) => t >= c.start && t < c.start + c.duration);
      const insertAt = under ? under.start + under.duration : vids.length ? vids[vids.length - 1].start + vids[vids.length - 1].duration : 0;
      for (const c of vids) if (c.start >= insertAt - 0.001) c.start += clip.duration;
      clip.start = insertAt;
      d.clips.push(clip);
      packMainTrack(d);
    } else {
      d.clips.push(clip);
    }
  });
  useProject.getState().select(clip.id);
  // Abspielkopf auf den neuen Clip setzen → weitere Medien werden der Reihe nach angehängt
  if (track === 'video') useProject.getState().setTime(clip.start);
}

export function addText(style: Partial<TextStyle> & { kind: 'title' | 'subtitle' }) {
  const st = useProject.getState();
  if (!st.project) return;
  const text = { ...defaultText(style.kind), ...style };
  ensureFont(text.font);
  const clip = baseClip('text', st.time, 3, { text, volume: 0 });
  st.commit((d) => { d.clips.push(clip); });
  useProject.getState().select(clip.id);
}

export function updateClip(id: string, patch: Partial<Clip>, live = false) {
  const st = useProject.getState();
  const fn = (d: ProjectData) => {
    const c = d.clips.find((x) => x.id === id);
    if (!c) return;
    Object.assign(c, patch);
    if (c.track === 'video' && ('duration' in patch || 'speed' in patch)) packMainTrack(d);
  };
  live ? st.live(fn) : st.commit(fn);
}

export function updateText(id: string, patch: Partial<TextStyle>, live = false) {
  const st = useProject.getState();
  const fn = (d: ProjectData) => {
    const c = d.clips.find((x) => x.id === id);
    if (c?.text) c.text = { ...c.text, ...patch };
  };
  if (patch.font) ensureFont(patch.font);
  live ? st.live(fn) : st.commit(fn);
}

export function setTransition(id: string, tr: Transition | undefined) {
  updateClip(id, { transitionIn: tr });
}

/** Maximale Timeline-Dauer eines Clips ab inPoint (Quelllänge) */
export function maxDurationFor(c: Clip): number {
  const a = getAsset(c.assetId);
  if (!a || a.kind === 'image' || !a.duration || c.track === 'text') return 3600;
  return Math.max(0.1, (a.duration - c.inPoint) / c.speed);
}

export function splitAtPlayhead() {
  const st = useProject.getState();
  if (!st.project) return;
  const t = st.time;
  const sel = st.project.data.clips.find((c) => c.id === st.selectedId);
  const targets = sel && t > sel.start + 0.05 && t < sel.start + sel.duration - 0.05
    ? [sel]
    : st.project.data.clips.filter((c) => c.track === 'video' && t > c.start + 0.05 && t < c.start + c.duration - 0.05);
  if (!targets.length) { toast('Abspielkopf über einen Clip stellen zum Teilen'); return; }
  let newId: string | null = null;
  st.commit((d) => {
    for (const tc of targets) {
      const c = d.clips.find((x) => x.id === tc.id)!;
      const leftDur = t - c.start;
      const right: Clip = JSON.parse(JSON.stringify(c));
      right.id = uid();
      right.start = t;
      right.duration = c.duration - leftDur;
      right.inPoint = c.inPoint + leftDur * c.speed;
      right.fadeIn = 0;
      right.transitionIn = undefined;
      if (right.text) right.text = { ...right.text };
      c.duration = leftDur;
      c.fadeOut = 0;
      d.clips.push(right);
      newId = right.id;
    }
  });
  if (newId) st.select(newId);
}

export function deleteSelected() {
  const st = useProject.getState();
  const id = st.selectedId;
  if (!id || !st.project) return;
  const wasVideo = st.project.data.clips.find((c) => c.id === id)?.track === 'video';
  st.commit((d) => {
    d.clips = d.clips.filter((c) => c.id !== id);
    if (wasVideo) packMainTrack(d);
  });
  st.select(null);
}

export function duplicateSelected() {
  const st = useProject.getState();
  const c = st.project?.data.clips.find((x) => x.id === st.selectedId);
  if (!c) return;
  const copy: Clip = { ...JSON.parse(JSON.stringify(c)), id: uid(), start: c.start + c.duration };
  st.commit((d) => {
    if (c.track === 'video') {
      for (const x of d.clips) if (x.track === 'video' && x.start >= c.start + c.duration - 0.001) x.start += c.duration;
    }
    d.clips.push(copy);
    if (c.track === 'video') packMainTrack(d);
  });
  st.select(copy.id);
}
