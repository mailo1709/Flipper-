// Mischpult-Aktionen: Spur-Regler, Lautheit messen und angleichen
import type { ProjectData, TrackKind, TrackState } from '../types';
import { TRACKS } from '../types';
import { useProject, projectDuration } from '../store/projectStore';
import { setTrackState, trackKey } from '../timeline/tracks';
import { isAudible, busKey, renderMix } from '../engine/audio';
import { loudness } from './mixMath';

export const parseKey = (key: string) => { const [k, l] = key.split(':'); return { kind: k as TrackKind, lane: +l || 0 }; };

/** Spuren mit Ton (für die Kanalzüge), sortiert: Video, Voiceover, Musik, Sounds */
export function mixChannels(d: ProjectData): { key: string; kind: TrackKind; lane: number; label: string; color: string; state: TrackState }[] {
  const keys = new Set(d.clips.filter(isAudible).map(busKey));
  const order = TRACKS.map((t) => t.kind);
  return [...keys].map((key) => {
    const { kind, lane } = parseKey(key);
    const t = TRACKS.find((x) => x.kind === kind)!;
    const state = d.tracks?.[key] ?? {};
    const label = state.name ?? (kind === 'video' ? 'Video-Ton' : t.label) + (lane ? ` ${lane + 1}` : '');
    return { key, kind, lane, label, color: t.color, state };
  }).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.lane - b.lane);
}

/** Spur-Einstellung ändern (live = ohne eigenen Rückgängig-Schritt, z. B. beim Ziehen) */
export function setChannel(key: string, patch: Partial<TrackState>, live = false) {
  const { kind, lane } = parseKey(key);
  const st = useProject.getState();
  const fn = (d: ProjectData) => setTrackState(d, kind, lane, patch);
  live ? st.live(fn) : st.commit(fn);
}

export function setMaster(v: number, live = false) {
  const st = useProject.getState();
  const fn = (d: ProjectData) => { d.masterVolume = v; };
  live ? st.live(fn) : st.commit(fn);
}

/** Alle Mischpult-Regler zurück auf neutral */
export function resetMixer() {
  useProject.getState().commit((d) => {
    for (const k of Object.keys(d.tracks ?? {})) { const t = d.tracks![k]; delete t.gain; delete t.pan; delete t.solo; }
    d.masterVolume = 1;
  });
}

/** Lautheit des fertigen Videos messen (rechnet die Tonspur wie beim Export) */
export async function measureLoudness(d: ProjectData): Promise<{ lufs: number; peak: number }> {
  const dur = projectDuration(d);
  if (dur <= 0.5) throw new Error('Das Video ist zu kurz zum Messen');
  const buf = await renderMix(d, dur, 48000);
  const chs = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  return loudness(chs, 48000);
}

/** Gesamtlautstärke so einstellen, dass das Video die Ziel-Lautheit hat (bis zu 3 Durchgänge wegen Limiter) */
export async function normalizeLoudness(target: number, onStep?: (i: number) => void): Promise<{ before: number; after: number; master: number }> {
  const st = useProject.getState();
  if (!st.project) throw new Error('Kein Projekt');
  let d: ProjectData = JSON.parse(JSON.stringify(st.project.data));
  const first = await measureLoudness(d);
  if (!isFinite(first.lufs)) throw new Error('Kein Ton im Video');
  let cur = first.lufs;
  for (let i = 0; i < 3 && Math.abs(cur - target) > 0.5; i++) {
    onStep?.(i + 1);
    d.masterVolume = Math.max(0.05, Math.min(4, d.masterVolume * Math.pow(10, (target - cur) / 20)));
    cur = (await measureLoudness(d)).lufs;
    if (d.masterVolume >= 4) break;
  }
  const master = Math.round(d.masterVolume * 1000) / 1000;
  useProject.getState().commit((x) => { x.masterVolume = master; x.loudness = { target, measured: Math.round(cur * 10) / 10 }; });
  return { before: first.lufs, after: cur, master };
}

export { trackKey };
