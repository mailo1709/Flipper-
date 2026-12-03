// Voiceover/Skript → fertiges Video: passende Bilder je Satz, Untertitel, Musik unter der Stimme.
// Ein Rückgängig-Schritt, Originale bleiben unverändert.
import type { Asset, Clip, Keyframe } from '../types';
import { uid } from '../types';
import { db } from '../db/db';
import { useProject, snapshotVersion } from './projectStore';
import { getAsset, putAsset, loadAssets } from '../engine/assets';
import { modelStatus } from '../subtitles/model';
import { renderSpeech, transcribe, cardsToClips } from '../subtitles/transcribe';
import { chunksToWords, groupWords, spreadWords, type Word } from '../subtitles/build';
import { speechSegments } from '../library/ai/analysis';
import { analyzeAsset } from '../ai/analyze';
import { candidates, musicClip, titleClip, type Style } from '../ai/director';
import { alignScript, keywords, matchScore, planBroll, scriptTiming, splitScript, wordsToSegments, type PoolItem, type Segment } from '../ai/script';
import { directorSources, pickMusic, type MusicChoice } from './directorActions';
import { VOICES } from '../tts/voices';
import { speak } from '../tts/tts';
import { saveBlobAsset } from '../library/importer';
import { probeAudio } from '../library/thumbs';

export interface VoiceRun {
  script: string;
  /** Auch Videos/Bilder aus dem Data Center verwenden (sonst nur die im Projekt) */
  library: boolean;
  subtitles: boolean;
  subStyle: string;
  music: MusicChoice;
  style: Style;
  title: string;
  /** Skript mit Offline-Stimme vorlesen lassen (statt eigener Aufnahme) */
  voiceId?: string;
  speed?: number;
}
type Progress = (p: number, label: string) => void;

const TR: Record<Style, string[]> = { ruhig: ['crossfade', 'dissolve'], ausgewogen: ['crossfade', 'slideleft', 'zoomin'], dynamisch: ['whipleft', 'zoompunch', 'flashwhite'] };
const KB = ['zoomin', 'panright', 'zoomout', 'panleft'] as const;

export async function hasVoice(): Promise<boolean> {
  return !!useProject.getState().project?.data.clips.some((c) => c.track === 'voice');
}

/** Sätze mit Zeiten aus Voiceover (Spracherkennung oder Skript-Verteilung) oder aus dem Skript allein */
async function segmentsFor(o: VoiceRun, onP?: Progress): Promise<{ segs: Segment[]; words?: Word[]; source: string; voiceClip?: Clip }> {
  const d = useProject.getState().project!.data;
  const voice = d.clips.some((c) => c.track === 'voice');
  const sentences = splitScript(o.script);
  const tts = o.voiceId ? VOICES.find((v) => v.id === o.voiceId) : undefined;
  if (tts) {
    if (!sentences.length) throw new Error('Zum Vorlesen zuerst ein Skript eintippen.');
    const r = await speak(tts, sentences, { speed: o.speed }, (t, p) => onP?.(0.05 + p * 0.3, t));
    let peaks: number[] | undefined;
    try { peaks = (await probeAudio(r.wav)).peaks; } catch { /* ohne Wellenform */ }
    const asset = await saveBlobAsset(r.wav, { title: `Vorgelesen (${tts.label.split(' ')[0]}): ${sentences[0].slice(0, 30)}`, category: 'voice', ext: '.wav', duration: r.duration, peaks });
    putAsset(asset);
    const voiceClip: Clip = { id: uid(), track: 'voice', start: 0, duration: +r.duration.toFixed(3), assetId: asset.id, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ai: true };
    return { segs: r.segs, source: `Offline-Stimme ${tts.label}`, voiceClip };
  }
  if (!voice) {
    if (!sentences.length) throw new Error('Nimm zuerst ein Voiceover auf oder schreib ein Skript.');
    return { segs: scriptTiming(sentences), source: 'Skript (geschätzte Sprechzeit)' };
  }
  onP?.(0.05, 'Voiceover wird vorbereitet …');
  const { audio } = await renderSpeech(d, true);
  const ready = (await modelStatus()).ready;
  if (ready) {
    const r = await transcribe(audio, 'german', (s) => onP?.(0.15, s));
    const words = chunksToWords(r.chunks, r.level);
    if (words.length) return { segs: wordsToSegments(words), words, source: 'Spracherkennung (Whisper)' };
  }
  if (!sentences.length) throw new Error('Für Voiceover ohne Skript wird die Spracherkennung gebraucht – im Download-Center laden oder Skript eintippen.');
  const speech = speechSegments(audio, 16000, { minSilence: 0.3 });
  const segs = alignScript(sentences, speech);
  if (!segs.length) throw new Error('Im Voiceover wurde keine Sprache gefunden.');
  return { segs, source: 'Skript an Sprechpausen ausgerichtet' };
}

async function poolFor(o: VoiceRun, allText: string): Promise<PoolItem[]> {
  const d = useProject.getState().project!.data;
  const ids = (d.aiDirector?.assetIds as string[] | undefined) ?? directorSources(d);
  await loadAssets(ids);
  const items: Asset[] = ids.map((id) => getAsset(id)).filter((a): a is Asset => !!a && (a.kind === 'video' || a.kind === 'image'));
  if (o.library) {
    const kw = keywords(allText);
    const lib = await db.assets.where('category').anyOf(['video', 'image', 'user']).toArray();
    const scored = lib.filter((a) => (a.kind === 'video' || a.kind === 'image') && !ids.includes(a.id))
      .map((a) => ({ a, s: matchScore(kw, { id: a.id, kind: a.kind as 'video', duration: a.duration ?? 0, words: [a.title, a.sub ?? '', ...(a.tags ?? [])], order: 0 }) }))
      .filter((x) => x.s > 0).sort((x, y) => y.s - x.s).slice(0, 60);
    items.push(...scored.map((x) => x.a));
  }
  return items.map((a, i) => ({ id: a.id, kind: a.kind as 'video' | 'image', duration: a.duration ?? 0, words: [a.title, a.sub ?? '', ...(a.tags ?? [])].filter(Boolean), order: i }));
}

export async function produceFromVoice(o: VoiceRun, onP?: Progress): Promise<{ sentences: number; shots: number; source: string; matched: number }> {
  const st = useProject.getState();
  if (!st.project) throw new Error('Kein Projekt geöffnet');
  const { segs, words, source, voiceClip } = await segmentsFor(o, onP);
  if (!segs.length) throw new Error('Keine Sätze gefunden');
  onP?.(0.4, 'Passende Bilder werden gesucht …');
  const pool = await poolFor(o, segs.map((s) => s.text).join(' ') + ' ' + o.script);
  if (!pool.length) throw new Error('Keine Videos oder Bilder – lege Medien in die Timeline oder aktiviere „auch Data Center“.');
  const shots = planBroll(segs, pool);

  // Für Videos die besten Stellen (bereits gespeicherte Analyse wird wiederverwendet)
  const vids = [...new Set(shots.filter((s) => s.kind === 'video').map((s) => s.assetId))];
  const best = new Map<string, { inPoint: number; score: number }[]>();
  for (let i = 0; i < vids.length; i++) {
    const a = getAsset(vids[i]) ?? (await db.assets.get(vids[i]));
    if (!a) continue;
    putAsset(a);
    onP?.(0.45 + (i / vids.length) * 0.4, `Analysiere ${i + 1}/${vids.length}: ${a.title}`);
    try {
      const prof = await analyzeAsset(a, i);
      best.set(a.id, candidates(prof, o.style, false).sort((x, y) => y.score - x.score).map((c) => ({ inPoint: c.inPoint, score: c.score })));
    } catch { best.set(a.id, [{ inPoint: 0, score: 0 }]); }
  }
  for (const s of shots) if (s.kind === 'image') { const a = getAsset(s.assetId) ?? (await db.assets.get(s.assetId)); if (a) putAsset(a); }

  onP?.(0.88, 'Timeline wird gebaut …');
  const usedIn = new Map<string, number>();
  const clips: Clip[] = shots.map((s, i) => {
    const c: Clip = { id: uid(), track: 'video', start: s.start, duration: s.dur, assetId: s.assetId, inPoint: 0, speed: 1, volume: 0, fadeIn: 0, fadeOut: 0, ai: true };
    if (s.kind === 'image') c.kenBurns = KB[i % KB.length];
    else {
      const a = getAsset(s.assetId);
      const len = a?.duration ?? s.dur;
      const list = best.get(s.assetId) ?? [{ inPoint: 0, score: 0 }];
      const k = usedIn.get(s.assetId) ?? 0; usedIn.set(s.assetId, k + 1);
      const ip = list[k % list.length]?.inPoint ?? 0;
      c.inPoint = +Math.max(0, Math.min(ip, len - s.dur)).toFixed(3);
      if (len < s.dur) c.speed = +Math.max(0.5, len / s.dur).toFixed(3); // zu kurz → leichte Zeitlupe
      c.keyframes = [
        { t: 0, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 } as Keyframe,
        { t: s.dur, x: 0.5, y: 0.5, scale: o.style === 'ruhig' ? 1.05 : 1.1, rotation: 0, opacity: 1 } as Keyframe,
      ];
    }
    // Übergang an Satzanfängen
    if (i > 0 && shots[i - 1].seg !== s.seg) c.transitionIn = { type: TR[o.style][i % TR[o.style].length] as any, duration: Math.min(o.style === 'ruhig' ? 0.6 : 0.35, s.dur / 2) };
    return c;
  });
  if (clips.length) clips[clips.length - 1].fadeOut = 0.5;
  const out: Clip[] = [...clips];
  if (voiceClip) out.push(voiceClip);
  const total = clips.length ? clips[clips.length - 1].start + clips[clips.length - 1].duration : 0;

  if (o.subtitles) {
    const w = words ?? segs.flatMap((s) => spreadWords(s.text, s.start, s.end));
    out.push(...cardsToClips(groupWords(w), o.subStyle));
  }
  const speech = segs.map((s) => [s.start, s.end] as [number, number]);
  const music = await pickMusic(o.music, o.style, total, Date.now() % 9973);
  if (music) { putAsset(music); const m = musicClip(music.id, music.duration ?? total, total, speech, true); m.ai = true; out.push(m); }
  if (o.title.trim()) { const t = titleClip(o.title.trim(), o.style); t.ai = true; out.push(t); }

  await snapshotVersion(true);
  useProject.getState().commit((d) => {
    d.clips = d.clips.filter((c) => {
      if (c.track === 'video') return false;
      if (o.subtitles && c.autoSub) return false;
      if (c.ai && (c.track !== 'music' || o.music !== 'keep')) return false;
      if (voiceClip && c.track === 'voice') return false; // neue Vorlese-Stimme ersetzt die alte Tonspur (Datei bleibt erhalten)
      return true;
    }).concat(out);
    // Anweisungen („Szene 2 länger“ …) arbeiten danach direkt auf diesem Schnitt
    d.aiDirector = undefined;
  });
  useProject.getState().setTime(0);
  onP?.(1, 'Fertig');
  return { sentences: segs.length, shots: clips.length, source, matched: shots.filter((s) => s.score > 0).length };
}
