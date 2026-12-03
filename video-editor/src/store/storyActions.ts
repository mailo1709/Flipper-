// Story Factory: Plan speichern, Medien zuordnen, an den Teleprompter geben, Video produzieren (ein Rückgängig-Schritt)
import type { Asset, Clip, Keyframe, ProjectData } from '../types';
import { uid } from '../types';
import { db } from '../db/db';
import { useProject, snapshotVersion } from './projectStore';
import { getAsset, putAsset, loadAssets } from '../engine/assets';
import { defaultText } from '../engine/text';
import { matchScore } from '../ai/script';
import { musicClip, titleClip } from '../ai/director';
import { cardsToClips } from '../subtitles/transcribe';
import { groupWords, spreadWords } from '../subtitles/build';
import { VOICES } from '../tts/voices';
import { speak } from '../tts/tts';
import { saveBlobAsset } from '../library/importer';
import { probeAudio } from '../library/thumbs';
import { directorSources, pickMusic } from './directorActions';
import { setScript } from './prompterActions';
import { chosenTake } from '../prompter/sections';
import { mainMood, type Scene, type StoryPlan } from '../story/plan';

type Progress = (p: number, label: string) => void;

export function saveStory(p: StoryPlan) {
  useProject.getState().commit((d) => { d.story = JSON.parse(JSON.stringify(p)); });
}

const words = (a: Asset) => [a.title, a.sub ?? '', ...(a.tags ?? [])].filter(Boolean);

/** Für jede Szene die passendsten Bilder/Videos (Projekt + Data Center), beste zuerst */
export async function matchStoryMedia(p: StoryPlan): Promise<StoryPlan> {
  const d = useProject.getState().project?.data;
  const own = d ? directorSources(d) : [];
  await loadAssets(own);
  const lib = await db.assets.where('category').anyOf(['video', 'image', 'user']).toArray();
  const pool = [...own.map((id) => getAsset(id)).filter((a): a is Asset => !!a), ...lib.filter((a) => !own.includes(a.id))].filter((a) => a.kind === 'video' || a.kind === 'image');
  const used = new Map<string, number>();
  const scenes = p.scenes.map((s) => {
    const kw = s.search.map((x) => x.replace(/ \(en\)$/, ''));
    const ranked = pool.map((a, i) => ({ a, s: matchScore(kw, { id: a.id, kind: a.kind as 'video', duration: a.duration ?? 0, words: words(a), order: i }) - (used.get(a.id) ?? 0) * 0.3 }))
      .filter((x) => x.s > 0.2).sort((x, y) => y.s - x.s).slice(0, 6).map((x) => x.a.id);
    if (ranked[0]) used.set(ranked[0], (used.get(ranked[0]) ?? 0) + 1);
    return { ...s, media: ranked, chosen: ranked.length ? 0 : undefined };
  });
  return { ...p, scenes };
}

/** Szenen als Abschnitte an den Teleprompter geben */
export function storyToPrompter(p: StoryPlan) {
  setScript(p.scenes.map((s) => s.text).join('\n\n'), 'absatz');
}

export interface StoryRun { voice: 'none' | 'prompter' | string; subtitles: boolean; music: boolean; sfx: boolean; sourcesCard: boolean; titleCard: boolean; subStyle: string }

export async function produceStory(p: StoryPlan, o: StoryRun, onP?: Progress): Promise<{ scenes: number; duration: number; missingMedia: number }> {
  const st = useProject.getState();
  if (!st.project) throw new Error('Kein Projekt geöffnet');
  const scenes = p.scenes;
  if (!scenes.length) throw new Error('Plan hat keine Szenen');
  // 1) Zeiten je Szene (und Stimme)
  const voiceClips: Clip[] = [];
  const durs: number[] = scenes.map((s) => s.dur);
  const lead = o.titleCard && p.title ? 2.2 : 0;
  if (o.voice !== 'none' && o.voice !== 'prompter') {
    const v = VOICES.find((x) => x.id === o.voice);
    if (!v) throw new Error('Stimme nicht gefunden');
    const r = await speak(v, scenes.map((s) => s.text), { pause: 0.5 }, (t, q) => onP?.(q * 0.5, t));
    let peaks: number[] | undefined; try { peaks = (await probeAudio(r.wav)).peaks; } catch { /* egal */ }
    const a = await saveBlobAsset(r.wav, { title: `Story-Stimme: ${p.title || scenes[0].text.slice(0, 30)}`, category: 'voice', ext: '.wav', duration: r.duration, peaks });
    putAsset(a);
    voiceClips.push({ id: uid(), track: 'voice', start: lead, duration: +r.duration.toFixed(3), assetId: a.id, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ai: true });
    // Szenenlängen = Abstand der Satzanfänge
    r.segs.forEach((sg, i) => { durs[i] = +((r.segs[i + 1]?.start ?? r.duration) - (i === 0 ? 0 : sg.start)).toFixed(3); });
  } else if (o.voice === 'prompter') {
    const secs = st.project.data.prompter?.sections ?? [];
    let t = lead;
    scenes.forEach((s, i) => {
      const take = chosenTake(secs.find((x) => x.text === s.text) ?? { id: '', text: '', takes: [] });
      const a = take && getAsset(take.assetId);
      if (take && a && take.kind === 'audio') {
        voiceClips.push({ id: uid(), track: 'voice', start: +t.toFixed(3), duration: +(a.duration ?? take.dur).toFixed(3), assetId: a.id, inPoint: 0, speed: 1, volume: 1, fadeIn: 0.02, fadeOut: 0.05, ai: true });
        durs[i] = +((a.duration ?? take.dur) + 0.3).toFixed(3);
      }
      t += durs[i];
    });
    if (!voiceClips.length) throw new Error('Im Teleprompter sind noch keine Aufnahmen zu diesen Szenen.');
  }
  // 2) Bilder je Szene
  onP?.(0.6, 'Szenen werden gebaut …');
  const ids = [...new Set(scenes.flatMap((s) => s.media))];
  for (const id of ids) { const a = getAsset(id) ?? (await db.assets.get(id)); if (a) putAsset(a); }
  const out: Clip[] = [...voiceClips];
  const KB = { zoomin: 'zoomin', zoomout: 'zoomout', panleft: 'panleft', panright: 'panright', punch: 'zoomin' } as const;
  let t = 0, missing = 0;
  if (lead) {
    const tc = titleClip(p.title, 'ruhig'); tc.start = 0.1; tc.duration = lead; tc.ai = true; out.push(tc);
    // schwarzer Hintergrund: Titelkarte ohne Bild (Projekt-Hintergrund)
    t = lead;
  }
  scenes.forEach((s, i) => {
    const dur = durs[i];
    const list = s.media.length ? [s.media[s.chosen ?? 0], ...s.media.filter((_, k) => k !== (s.chosen ?? 0))] : [];
    if (!list.length) missing++;
    const n = list.length ? Math.max(1, Math.min(list.length, Math.ceil(dur / 4.5))) : 0;
    for (let k = 0; k < n; k++) {
      const a = getAsset(list[k]);
      const d = dur / n;
      const c: Clip = { id: uid(), track: 'video', start: +(t + k * d).toFixed(3), duration: +d.toFixed(3), assetId: list[k], inPoint: 0, speed: 1, volume: 0, fadeIn: 0, fadeOut: 0, ai: true };
      if (a?.kind === 'image') c.kenBurns = KB[s.motion];
      else {
        if (a?.duration && a.duration > d) c.inPoint = +Math.min(a.duration * 0.25, a.duration - d).toFixed(3);
        const z = s.motion === 'punch';
        c.keyframes = [{ t: 0, x: 0.5, y: 0.5, scale: z ? 1.18 : 1, rotation: 0, opacity: 1 } as Keyframe, { t: +d.toFixed(3), x: 0.5, y: 0.5, scale: z ? 1 : 1.08, rotation: 0, opacity: 1, ease: z ? 'expo' : 'linear' } as Keyframe];
      }
      if (k === 0 && s.transition !== 'none' && (i > 0 || lead)) c.transitionIn = { type: s.transition as any, duration: Math.min(0.6, d / 3) };
      out.push(c);
    }
    if (s.illustration) {
      const tx = { ...defaultText('subtitle', 'Illustration'), size: 30, y: 0.08, x: 0.86, box: true, animIn: 'none', animOut: 'none' } as Clip['text'];
      out.push({ id: uid(), track: 'text', start: +t.toFixed(3), duration: +dur.toFixed(3), inPoint: 0, speed: 1, volume: 0, fadeIn: 0, fadeOut: 0, text: tx, ai: true });
    }
    t += dur;
  });
  const total = t;
  // 3) Untertitel, Musik, Sounds, Quellen
  const segs = scenes.map((s, i) => { const st0 = lead + durs.slice(0, i).reduce((a, b) => a + b, 0); return { text: s.text, start: st0, end: st0 + Math.max(0.5, durs[i] - 0.4) }; });
  if (o.subtitles) out.push(...cardsToClips(groupWords(segs.flatMap((s) => spreadWords(s.text, s.start, s.end))), o.subStyle));
  if (o.music) {
    const m = await pickMusic(mainMood(p), 'ruhig', total, Date.now() % 9973);
    if (m) { putAsset(m); const mc = musicClip(m.id, m.duration ?? total, total, segs.map((s) => [s.start, s.end] as [number, number]), true); mc.ai = true; out.push(mc); }
  }
  if (o.sfx) {
    const cache = new Map<string, Asset[]>();
    let last = -10;
    for (let i = 0; i < scenes.length; i++) {
      const type = scenes[i].sfx[0];
      if (!type || segs[i].start - last < 3) continue;
      if (!cache.has(type)) cache.set(type, (await db.assets.where('[category+sub]').equals(['sfx', type]).toArray()).filter((a) => (a.duration ?? 0) > 0.2).slice(0, 4));
      const a = cache.get(type)![i % Math.max(1, cache.get(type)!.length)];
      if (!a) continue;
      putAsset(a);
      const d = Math.min(a.duration ?? 2, type === 'ambience' ? durs[i] : 2.5);
      out.push({ id: uid(), track: 'sfx', start: +Math.max(0, segs[i].start - 0.2).toFixed(3), duration: +d.toFixed(3), assetId: a.id, inPoint: 0, speed: 1, volume: type === 'ambience' ? 0.25 : 0.4, fadeIn: 0.1, fadeOut: 0.3, ai: true });
      last = segs[i].start;
    }
  }
  let end = total;
  if (o.sourcesCard) {
    const src = [...new Set(scenes.map((s) => s.source?.trim()).filter(Boolean) as string[])].map((u) => u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]);
    if (src.length) {
      const tx = { ...defaultText('subtitle', 'Quellen: ' + [...new Set(src)].join(' · ')), size: 36, y: 0.5 } as Clip['text'];
      out.push({ id: uid(), track: 'text', start: +end.toFixed(3), duration: 3, inPoint: 0, speed: 1, volume: 0, fadeIn: 0, fadeOut: 0, text: tx, ai: true });
      end += 3;
    }
  }
  onP?.(0.95, 'Wird in die Timeline gelegt …');
  await snapshotVersion(true);
  useProject.getState().commit((d: ProjectData) => {
    d.clips = d.clips.filter((c) => !(c.track === 'video' || c.ai || (o.subtitles && c.autoSub) || (o.voice !== 'none' && c.take))).concat(out);
    d.story = JSON.parse(JSON.stringify(p));
    d.aiDirector = undefined;
  });
  useProject.getState().setTime(0);
  return { scenes: scenes.length, duration: end, missingMedia: missing };
}
