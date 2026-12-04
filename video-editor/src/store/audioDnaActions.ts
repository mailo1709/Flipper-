// Audio DNA im Editor: Song analysieren, Musik passend kürzen, Schnitte und Soundeffekte zur Musik.
// Jede Änderung läuft über die Vorschau (stagePlan); die Musikdatei selbst wird nie verändert –
// gekürzt wird nur, welcher Teil des Songs abgespielt wird (Startpunkt + Länge des Clips).
import type { Asset, Clip } from '../types';
import { uid } from '../types';
import { db } from '../db/db';
import { useProject } from './projectStore';
import { stagePlan } from './planActions';
import { getAsset, putAsset } from '../engine/assets';
import { maxDurationFor } from './actions';
import { packMainTrack, clipEnd } from '../timeline/logic';
import { monoSamples } from '../library/ai/sources';
import { beatTimes, snapDurationsToBeats } from '../library/ai/analysis';
import { estimateBpm } from '../library/bpm';
import { analyzeDna, energyCurve, fitWindow, cutPoints, sfxPoints, type MusicDna, type SfxKind } from '../ai/audioDna';

const cache = new Map<string, MusicDna>();
const proj = () => useProject.getState();

/** Song eines Musik-Clips analysieren (Ergebnis wird je Datei gemerkt) */
export async function musicDna(c: Clip): Promise<MusicDna> {
  const id = c.assetId;
  const hit = id ? cache.get(id) : undefined;
  if (hit) return hit;
  const a = id ? getAsset(id) : undefined;
  if (!a || !id) throw new Error('Musik-Datei fehlt');
  const { x, sr } = await monoSamples(a);
  const bpm = a.bpm ?? estimateBpm(x, sr);
  const beats = bpm ? beatTimes(x, sr, bpm) : [];
  const dna = analyzeDna(energyCurve(x, sr, 10), 10, beats, bpm);
  cache.set(id, dna);
  return dna;
}

/** Nur für Tests im Browser: fertige Analyse setzen */
export function setDnaForTest(assetId: string, dna: MusicDna) { cache.set(assetId, dna); }

const toTimeline = (c: Clip, s: number) => c.start + (s - c.inPoint) / c.speed;
const songRange = (c: Clip): [number, number] => [c.inPoint, c.inPoint + c.duration * c.speed];

/** Länge der Hauptspur (für „so lang wie das Video“) */
export function videoLength(): number {
  const d = proj().project?.data;
  if (!d) return 0;
  return d.clips.filter((x) => x.track === 'video').reduce((m, x) => Math.max(m, clipEnd(x)), 0);
}

/** Musik auf `target` Sekunden kürzen – an Takt- bzw. Abschnittsgrenzen, möglichst mit Drop. */
export async function fitMusic(c: Clip, target: number) {
  const dna = await musicDna(c);
  const w = fitWindow(dna, target * c.speed);
  return stagePlan(`Musik auf ${Math.round(target)} s`, async () => {
    proj().commit((d) => {
      const y = d.clips.find((z) => z.id === c.id);
      if (!y) return;
      y.inPoint = w.start;
      y.duration = +((w.end - w.start) / y.speed).toFixed(3);
      y.fadeIn = w.start > 0.05 ? Math.min(0.15, y.duration / 4) : y.fadeIn;
      y.fadeOut = Math.min(Math.max(y.fadeOut, w.fadeOut), y.duration / 2);
    });
  });
}

/** Clips der Hauptspur auf musikalisch passende Schnittpunkte legen (im Drop schneller, in ruhigen Teilen langsamer). */
export async function cutsToMusic(c: Clip) {
  const dna = await musicDna(c);
  const [a, b] = songRange(c);
  const points = cutPoints(dna, a, b).map((s) => toTimeline(c, s));
  const d = proj().project!.data;
  const mains = d.clips.filter((x) => x.track === 'video').sort((p, q) => p.start - q.start);
  if (!mains.length) throw new Error('Keine Clips auf der Hauptspur');
  if (!points.length) throw new Error('In diesem Song wurden keine klaren Schnittpunkte gefunden');
  const dur = snapDurationsToBeats(mains.map((m) => m.duration), mains.map((m) => maxDurationFor(m)), points, mains[0].start, 1);
  return stagePlan('Schnitte zur Musik', async () => {
    proj().commit((dd) => {
      mains.forEach((m, i) => { const y = dd.clips.find((z) => z.id === m.id); if (y) { y.duration = dur[i]; y.fadeOut = Math.min(y.fadeOut, dur[i] / 2); y.fadeIn = Math.min(y.fadeIn, dur[i] / 2); } });
      packMainTrack(dd);
    });
  });
}

const SFX_SUBS: Record<SfxKind, string[]> = { riser: ['riser'], impact: ['impact', 'hit', 'drop'], whoosh: ['whoosh'] };

async function sfxAssets(): Promise<Partial<Record<SfxKind, Asset>>> {
  const out: Partial<Record<SfxKind, Asset>> = {};
  for (const k of Object.keys(SFX_SUBS) as SfxKind[]) {
    for (const sub of SFX_SUBS[k]) {
      const l = (await db.assets.where('[category+sub]').equals(['sfx', sub]).toArray()).filter((a) => (a.duration ?? 0) > 0.1 && (a.duration ?? 0) < 6);
      if (l.length) { out[k] = l[0]; break; }
    }
  }
  return out;
}

/** Riser vor dem Drop, Treffer auf dem Drop, Whoosh an Abschnittswechseln – nur mit Effekten, die in der Mediathek liegen. */
export async function sfxToMusic(c: Clip) {
  const dna = await musicDna(c);
  const [a, b] = songRange(c);
  const pts = sfxPoints(dna, a, b);
  if (!pts.length) throw new Error('Keine Abschnittswechsel im gespielten Teil – hier passen keine Effekte');
  const have = await sfxAssets();
  if (!have.riser && !have.impact && !have.whoosh) throw new Error('Keine Riser-, Treffer- oder Whoosh-Effekte in der Mediathek. Lege zuerst Soundeffekte an (Mediathek → Pakete).');
  const existing = proj().project!.data.clips.filter((x) => x.track === 'sfx').map((x) => x.start);
  const clips: Clip[] = [];
  for (const p of pts) {
    const as = have[p.kind];
    if (!as) continue;
    const t = toTimeline(c, p.t);
    const dur = Math.min(as.duration ?? 1, p.kind === 'riser' ? 4 : 1.5);
    const start = Math.max(0, p.kind === 'riser' ? t - dur : p.kind === 'whoosh' ? t - Math.min(0.25, dur / 2) : t);
    if (existing.some((s) => Math.abs(s - start) < 0.3)) continue;
    putAsset(as);
    clips.push({ id: uid(), track: 'sfx', start: +start.toFixed(3), duration: +dur.toFixed(3), assetId: as.id, inPoint: Math.max(0, (as.duration ?? dur) - dur) * (p.kind === 'riser' ? 1 : 0), speed: 1, volume: p.kind === 'impact' ? 0.6 : 0.45, fadeIn: p.kind === 'riser' ? Math.min(0.5, dur / 3) : 0, fadeOut: 0.1, ai: true });
  }
  if (!clips.length) throw new Error('Passende Effekte sind schon da');
  return stagePlan('Soundeffekte zur Musik', async () => { proj().commit((d) => { d.clips.push(...clips); }); });
}
