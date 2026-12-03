// Bearbeitungsaktionen (alle mit Undo)
import { useProject, projectDuration } from './projectStore';
import type { Asset, Clip, ProjectData, TextStyle, TrackKind, Transition } from '../types';
import { uid } from '../types';
import { putAsset, getAsset } from '../engine/assets';
import { defaultText, ensureFont } from '../engine/text';
import { toast } from './uiStore';
import { deleteClips } from '../timeline/tracks';
import { packMainTrack, insertMain, splitClip, maxDuration, type SourceInfo } from '../timeline/logic';
import { realignWords } from '../subtitles/build';

export function trackForAsset(a: Asset): TrackKind {
  if (a.category === 'music') return 'music';
  if (a.category === 'sfx') return 'sfx';
  if (a.category === 'voice') return 'voice';
  if (a.category === 'overlay' || a.sub === 'sticker') return 'overlay';
  if (a.kind === 'audio') return 'music';
  return 'video';
}

export function baseClip(track: TrackKind, start: number, duration: number, extra: Partial<Clip> = {}): Clip {
  return { id: uid(), track, start, duration, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra };
}

export { packMainTrack };

/** Quell-Infos eines Clips für die Timeline-Logik */
export function sourceInfo(c: Clip): SourceInfo {
  const a = getAsset(c.assetId);
  return a ? { kind: a.kind, duration: a.duration } : { kind: 'none' };
}

export function addAsset(a: Asset, opts: { track?: TrackKind; at?: number; lane?: number } = {}) {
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
  if (track === 'overlay' && a.sub === 'sticker') { clip.blend = 'normal'; clip.fit = 'contain'; clip.transform = { x: 0.5, y: 0.4, scale: 0.45, rotation: 0, opacity: 1 }; }
  else if (track === 'overlay') { clip.blend = 'screen'; clip.opacity = 0.8; clip.duration = Math.min(duration, Math.max(3, projectDuration(st.project.data) - t)); }
  if (track === 'music') { clip.volume = 0.6; clip.fadeIn = 0.5; clip.fadeOut = 1.5; }
  st.commit((d) => {
    if (track === 'video') {
      // Am Abspielkopf einfügen: hinter dem Clip unter dem Kopf, Rest nach hinten schieben
      insertMain(d, clip, t);
    } else {
      if (opts.lane) clip.lane = opts.lane;
      d.clips.push(clip);
    }
  });
  useProject.getState().select(clip.id);
  // Abspielkopf auf den neuen Clip setzen → weitere Medien werden der Reihe nach angehängt
  if (track === 'video') useProject.getState().setTime(clip.start);
}

/** Effekt-Ebene (Einstellungsebene) am Abspielkopf: wirkt auf alles darunter */
export function addAdjustLayer() {
  const st = useProject.getState();
  if (!st.project) return;
  const end = projectDuration(st.project.data);
  const dur = Math.max(1, Math.min(5, end - st.time > 0.5 ? end - st.time : 3));
  const clip = baseClip('adjust', st.time, dur, { volume: 0, filter: 'cinematic', filterIntensity: 1, opacity: 1 });
  st.commit((d) => { d.clips.push(clip); });
  useProject.getState().select(clip.id);
  toast('Effekt-Ebene hinzugefügt – wirkt auf alles darunter', 'ok');
  return clip;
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
    if (!c?.text) return;
    const next = { ...c.text, ...patch };
    // Untertitel-Text geändert → Wort-Zeiten für das Highlight neu zuordnen
    if (patch.content !== undefined && c.text.words) next.words = realignWords(patch.content, c.text.words, c.duration);
    c.text = next;
  };
  if (patch.font) ensureFont(patch.font);
  live ? st.live(fn) : st.commit(fn);
}

export function setTransition(id: string, tr: Transition | undefined) {
  updateClip(id, { transitionIn: tr });
}

/** Maximale Timeline-Dauer eines Clips ab inPoint (Quelllänge) */
export function maxDurationFor(c: Clip): number {
  return maxDuration(c, sourceInfo(c));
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
      const right = splitClip(d, tc.id, t, uid());
      if (right) newId = right.id;
    }
  });
  if (newId) st.select(newId);
}

/** Ausgewählte Clips löschen; ripple = Lücke in der Spur schließen (⇧⌫) */
export function deleteSelected(ripple = false) {
  const st = useProject.getState();
  const ids = st.selectedIds.length ? st.selectedIds : st.selectedId ? [st.selectedId] : [];
  if (!ids.length || !st.project) return;
  let n = 0;
  st.commit((d) => { n = deleteClips(d, ids, ripple); });
  if (n < ids.length) toast('Gesperrte Spur – nicht gelöscht');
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
