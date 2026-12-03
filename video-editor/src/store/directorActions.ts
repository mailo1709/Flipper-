// KI-Regie: aus vorhandenen Clips/Medien automatisch einen fertigen Schnitt bauen.
// Alles in EINEM Rückgängig-Schritt; Originaldateien werden nie verändert.
import type { Asset, Clip, ProjectData } from '../types';
import { db } from '../db/db';
import { useProject, snapshotVersion, createProject } from './projectStore';
import { baseClip } from './actions';
import { getAsset, putAsset, loadAssets } from '../engine/assets';
import { analyzeAsset } from '../ai/analyze';
import { chooseShots, fitToBeats, musicClip, sfxClips, shotsToClips, titleClip, type DirectorOpts, type MediaProfile, type Style } from '../ai/director';
import { monoSamples } from '../library/ai/sources';
import { beatTimes } from '../library/ai/analysis';
import { estimateBpm } from '../library/bpm';

export type MusicChoice = 'auto' | 'none' | 'keep' | string; // string = Stimmung oder Asset-ID ('id:…')
export interface DirectorRun extends DirectorOpts {
  music: MusicChoice;
  sfx: boolean;
  title: string;
  /** Musik-Takt für die Schnitte nutzen */
  beatSync: boolean;
  seed?: number;
  /** Feste Quellen (z. B. aus dem Data Center); sonst die Clips der Hauptspur */
  assetIds?: string[];
  /** Diese Musik nicht nochmal nehmen („andere Musik“) */
  avoidMusic?: string;
}

export const AUTO_MOODS: Record<Style, string[]> = {
  ruhig: ['chill', 'traurig', 'episch'],
  ausgewogen: ['chill', 'lustig', 'episch', 'spannend'],
  dynamisch: ['elektronisch', 'episch', 'spannend', 'lustig'],
};

type Progress = (p: number, label: string) => void;

/** Medien, aus denen geschnitten wird: Bilder/Videos der Hauptspur in Timeline-Reihenfolge */
export function directorSources(d: ProjectData): string[] {
  const ids: string[] = [];
  for (const c of [...d.clips].filter((c) => c.track === 'video' && c.assetId).sort((a, b) => a.start - b.start)) {
    const a = getAsset(c.assetId);
    if (a && (a.kind === 'video' || a.kind === 'image') && !ids.includes(a.id)) ids.push(a.id);
  }
  return ids;
}

const rng = (seed: number) => { let r = seed % 2147483647 || 1; return () => ((r = (r * 16807) % 2147483647) / 2147483647); };

/** Passende Musik aus der eigenen Mediathek (Data Center) suchen */
export async function pickMusic(choice: MusicChoice, style: Style, videoDur: number, seed = 1, avoid?: string): Promise<Asset | undefined> {
  if (choice === 'none' || choice === 'keep') return;
  if (choice.startsWith('id:')) return db.assets.get(choice.slice(3));
  const moods = choice === 'auto' ? AUTO_MOODS[style] : [choice];
  const rnd = rng(seed);
  for (const m of moods) {
    const list = (await db.assets.where('[category+sub]').equals(['music', m]).toArray()).filter((a) => a.id !== avoid);
    if (!list.length) continue;
    // lange genug bevorzugen, sonst die längsten
    const long = list.filter((a) => (a.duration ?? 0) >= videoDur * 0.9);
    const pool = long.length ? long : list.sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0)).slice(0, 3);
    return pool[Math.floor(rnd() * pool.length)];
  }
  if (choice !== 'auto') return;
  const any = (await db.assets.where('category').equals('music').toArray()).filter((a) => a.id !== avoid);
  return any.length ? any[Math.floor(rnd() * any.length)] : undefined;
}

async function pickWhooshes(): Promise<Asset[]> {
  for (const sub of ['whoosh', 'riser', 'hit']) {
    const l = (await db.assets.where('[category+sub]').equals(['sfx', sub]).toArray()).filter((a) => (a.duration ?? 0) > 0.1 && (a.duration ?? 0) < 4);
    if (l.length) return l.slice(0, 4);
  }
  return [];
}

async function musicBeats(a: Asset): Promise<number[] | undefined> {
  try {
    const { x, sr } = await monoSamples(a);
    const bpm = a.bpm ?? estimateBpm(x, sr);
    if (!bpm) return;
    return beatTimes(x, sr, bpm);
  } catch { return; }
}

export interface DirectorResult { clips: number; duration: number; music?: string; sources: number }

export async function runDirector(o: DirectorRun, onP?: Progress, signal?: AbortSignal, post?: (d: ProjectData) => void): Promise<DirectorResult> {
  const st = useProject.getState();
  if (!st.project) throw new Error('Kein Projekt geöffnet');
  const ids = o.assetIds?.length ? o.assetIds : directorSources(st.project.data);
  if (!ids.length) throw new Error('Keine Videos oder Bilder – füge zuerst Medien hinzu.');
  await loadAssets(ids);
  const profiles: MediaProfile[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (signal?.aborted) throw new Error('Abgebrochen');
    const a = getAsset(ids[i]) ?? (await db.assets.get(ids[i]));
    if (!a || (a.kind !== 'video' && a.kind !== 'image')) continue;
    putAsset(a);
    onP?.((i / ids.length) * 0.7, `Analysiere ${i + 1}/${ids.length}: ${a.title}`);
    profiles.push(await analyzeAsset(a, i, (p) => onP?.(((i + p) / ids.length) * 0.7, `Analysiere ${i + 1}/${ids.length}: ${a.title}`), signal));
  }
  if (!profiles.length) throw new Error('Keine passenden Medien gefunden');

  onP?.(0.72, 'Beste Stellen werden gewählt …');
  let shots = chooseShots(profiles, o);
  if (!shots.length) throw new Error('Keine brauchbaren Szenen gefunden');
  const roughDur = shots.reduce((t, s) => t + s.dur, 0);

  onP?.(0.78, 'Musik wird ausgesucht …');
  const music = await pickMusic(o.music, o.style, roughDur, o.seed ?? 1, o.avoidMusic);
  if (music) {
    putAsset(music);
    if (o.beatSync) {
      onP?.(0.82, 'Takt der Musik wird erkannt …');
      const beats = await musicBeats(music);
      if (beats?.length) shots = fitToBeats(shots, beats);
    }
  }
  const plan = shotsToClips(shots, o, o.seed ?? 1);
  const out: Clip[] = plan.clips;
  const hasVoice = st.project.data.clips.some((c) => c.track === 'voice');
  if (music) out.push(musicClip(music.id, music.duration ?? plan.duration, plan.duration, plan.speech, hasVoice));
  if (o.sfx) {
    onP?.(0.9, 'Soundeffekte …');
    const wh = await pickWhooshes();
    wh.forEach(putAsset);
    const trAt = new Set(plan.clips.filter((c) => c.transitionIn).map((c) => c.start));
    out.push(...sfxClips(plan.cutTimes, wh.map((a) => ({ id: a.id, duration: a.duration ?? 0.8 })), o.style, trAt));
  }
  if (o.title.trim()) out.push(titleClip(o.title.trim(), o.style));
  for (const c of out) c.ai = true;

  onP?.(0.96, 'Wird in die Timeline gelegt …');
  await snapshotVersion(true); // Sicherungsstand zusätzlich zum Rückgängig-Schritt
  const replaceMusic = o.music !== 'keep';
  useProject.getState().commit((d) => {
    d.clips = d.clips.filter((c) => {
      if (c.track === 'video') return false; // Hauptspur wird durch den neuen Schnitt ersetzt
      if (c.ai && (c.track !== 'music' || replaceMusic)) return false; // alte KI-Teile ersetzen
      return true;
    }).concat(out);
    const { avoidMusic: _a, ...keep } = o;
    d.aiDirector = { ...keep, assetIds: ids, music: o.music === 'keep' ? 'keep' : music ? 'id:' + music.id : o.music } as Record<string, unknown>;
    post?.(d);
  });
  useProject.getState().setTime(0);
  onP?.(1, 'Fertig');
  return { clips: plan.clips.length, duration: plan.duration, music: music?.title, sources: profiles.length };
}

/** Neues Projekt aus Medien (z. B. Auswahl im Data Center) – danach öffnet sich das KI-Studio */
export async function projectFromAssets(ids: string[]): Promise<number> {
  const list = (await db.assets.bulkGet(ids)).filter((a): a is Asset => !!a && (a.kind === 'video' || a.kind === 'image'));
  if (!list.length) throw new Error('Bitte Videos oder Bilder auswählen');
  const p = await createProject('KI-Video ' + new Date().toLocaleDateString('de-DE'));
  let t = 0;
  for (const a of list) {
    putAsset(a);
    const d = a.kind === 'video' ? Math.max(0.5, a.duration ?? 3) : 3;
    p.data.clips.push(baseClip('video', t, d, { assetId: a.id, volume: a.kind === 'video' ? 1 : 0 }));
    t += d;
  }
  await db.projects.put(p);
  useProject.getState().open(p);
  return list.length;
}
