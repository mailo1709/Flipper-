// Ton einzeln exportieren (WAV): Gesamtton, nur Voiceover, nur Musik, nur Sounds, nur Originalton der Videos
import { renderMix } from '../engine/audio';
import { encodeWav } from '../engine/wav';
import { projectDuration } from '../store/projectStore';
import type { ProjectData, TrackKind } from '../types';

export const STEMS: { id: string; label: string; tracks: TrackKind[] | null }[] = [
  { id: 'mix', label: 'Gesamter Ton', tracks: null },
  { id: 'voice', label: 'Nur Voiceover', tracks: ['voice'] },
  { id: 'music', label: 'Nur Musik', tracks: ['music'] },
  { id: 'sfx', label: 'Nur Sounds', tracks: ['sfx'] },
  { id: 'orig', label: 'Nur Originalton', tracks: ['video', 'overlay'] },
];

export function stemData(d: ProjectData, tracks: TrackKind[] | null): ProjectData {
  const c: ProjectData = JSON.parse(JSON.stringify(d));
  if (tracks) {
    c.clips = c.clips.filter((x) => tracks.includes(x.track));
    // ohne Sprache keine Absenkung (Ducking) der Musik im Einzel-Export
    if (!tracks.includes('voice')) c.clips = c.clips.filter((x) => x.track !== 'voice');
    for (const t of Object.values(c.tracks ?? {})) if (t) t.solo = false;
  }
  return c;
}

export function stemHasAudio(d: ProjectData, tracks: TrackKind[] | null): boolean {
  return d.clips.some((c) => (!tracks || tracks.includes(c.track)) && !!c.assetId && (c.volume ?? 1) > 0 && c.track !== 'text' && c.track !== 'adjust');
}

export async function renderStem(d: ProjectData, tracks: TrackKind[] | null, range?: { from: number; to: number }): Promise<Blob> {
  const data = stemData(d, tracks);
  const from = range?.from ?? 0;
  const dur = (range?.to ?? projectDuration(d)) - from;
  return encodeWav(await renderMix(data, Math.max(0.1, dur), 48000, from));
}
