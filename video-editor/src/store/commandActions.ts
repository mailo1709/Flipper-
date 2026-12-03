// Anweisungen an die KI ausführen – jede Anweisung ist EIN Rückgängig-Schritt.
import type { Keyframe, ProjectData } from '../types';
import { useProject, projectDuration } from './projectStore';
import { useUI } from './uiStore';
import { db } from '../db/db';
import { getAsset, putAsset } from '../engine/assets';
import { packMainTrack } from '../timeline/logic';
import { maxDurationFor } from './actions';
import { parseCommand, resolveRange, describe, type Cmd } from '../ai/commands';
import { musicClip, sfxClips, titleClip, type Style } from '../ai/director';
import { runDirector, pickMusic, type DirectorRun } from './directorActions';
import { cutRange, editTransition, moveTexts } from '../ai/copilot';
import { removeSilence } from './aiActions';
import type { Scope } from '../ai/editPlan';

const DEFAULTS: DirectorRun = { style: 'ausgewogen', target: 0, transitions: true, zooms: true, keepSpeech: true, music: 'auto', sfx: true, title: '', beatSync: true };
const TR: Record<Style, string[]> = { ruhig: ['crossfade', 'dissolve'], ausgewogen: ['crossfade', 'slideleft', 'zoomin'], dynamisch: ['whipleft', 'zoompunch', 'flashwhite', 'glitch'] };

export interface CommandResult { done: string[]; unknown: boolean; openSubtitles?: boolean; newVersion?: boolean; scopes?: Scope[] }

const mainClips = (d: ProjectData) => d.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
const punch = (dur: number, strong: boolean): Keyframe[] => [
  { t: 0, x: 0.5, y: 0.5, scale: strong ? 1.18 : 1, rotation: 0, opacity: 1 } as Keyframe,
  { t: +dur.toFixed(3), x: 0.5, y: 0.5, scale: strong ? 1 : 1.1, rotation: 0, opacity: 1, ease: strong ? 'expo' : 'linear' } as Keyframe,
];

/** Musik der KI an die (neue) Videolänge anpassen */
function fitMusic(d: ProjectData) {
  const dur = projectDuration({ ...d, clips: d.clips.filter((c) => c.track !== 'music' && c.track !== 'sfx') });
  for (const c of d.clips) if (c.track === 'music' && c.ai) {
    const src = getAsset(c.assetId)?.duration ?? c.duration;
    c.duration = +Math.max(0.5, Math.min(src - c.inPoint, dur - c.start)).toFixed(3);
    c.fadeOut = Math.min(2, c.duration / 4);
    if (c.volumeKeys) c.volumeKeys = c.volumeKeys.filter((k) => k.t <= c.duration);
  }
  for (const c of d.clips) if (c.track === 'sfx' && c.ai && c.start >= dur) c.duration = 0; // hinter dem Ende → weg
  d.clips = d.clips.filter((c) => c.duration > 0);
}

/** Abschnitt dynamischer/ruhiger: Szenen kürzen bzw. verlängern, Zooms und Blenden passend */
function restyle(d: ProjectData, style: Style, range: [number, number]) {
  const strong = style === 'dynamisch';
  let n = 0;
  for (const c of mainClips(d)) {
    const mid = c.start + c.duration / 2;
    if (mid < range[0] || mid > range[1]) continue;
    n++;
    if (strong) {
      c.duration = +Math.max(0.6, c.duration * 0.65).toFixed(3);
      if (getAsset(c.assetId)?.kind !== 'image') c.keyframes = punch(c.duration, n % 2 === 1);
      if (c.start > 0.01) c.transitionIn = { type: TR.dynamisch[n % TR.dynamisch.length] as any, duration: Math.min(0.3, c.duration / 2) };
    } else if (style === 'ruhig') {
      c.duration = +Math.min(maxDurationFor(c), c.duration * 1.5).toFixed(3);
      if (c.keyframes?.length === 2) c.keyframes = [{ ...c.keyframes[0], scale: 1 }, { ...c.keyframes[1], t: c.duration, scale: 1.06, ease: 'linear' } as Keyframe];
      if (c.start > 0.01) c.transitionIn = { type: 'crossfade' as any, duration: Math.min(0.7, c.duration / 2) };
    }
  }
  packMainTrack(d);
  return n;
}

export async function runCommand(text: string, onP?: (p: number, l: string) => void): Promise<CommandResult> {
  const cmds = parseCommand(text);
  if (!cmds.length) return { done: [], unknown: true };
  const st = useProject.getState();
  if (!st.project) throw new Error('Kein Projekt geöffnet');
  if (cmds.some((c) => c.k === 'undo')) { st.undo(); return { done: ['Rückgängig'], unknown: false }; }

  const prev = { ...DEFAULTS, ...(st.project.data.aiDirector as Partial<DirectorRun> | undefined) };
  const hasDirector = !!st.project.data.aiDirector;
  const opts: DirectorRun = { ...prev };
  let rerun = false;
  const direct: ((d: ProjectData) => void)[] = [];
  const done: string[] = [];
  let openSubtitles = false;
  let pauses = false, newVersion = false;
  const scopes: Scope[] = [];
  const curClip = () => { const v = mainClips(st.project!.data); return v.find((x) => x.id === st.selectedId) ?? v.find((x) => st.time >= x.start && st.time < x.start + x.duration) ?? v[0]; };
  const dur = projectDuration(st.project.data);
  const curMusic = st.project.data.clips.find((c) => c.track === 'music' && c.ai) ?? st.project.data.clips.find((c) => c.track === 'music');

  for (const c of cmds) {
    done.push(describe(c));
    switch (c.k) {
      case 'redo': rerun = true; opts.seed = ((opts.seed ?? 1) * 7 + 13) % 100000; break;
      case 'target': rerun = true; opts.target = Math.max(5, Math.min(180, c.sec ?? Math.round((prev.target || dur) + (c.delta ?? 0)))); break;
      case 'style':
        if (c.range || !hasDirector) {
          const cc = c.range?.rel === 'current' ? curClip() : undefined;
          const r: [number, number] = cc ? [cc.start, cc.start + cc.duration] : resolveRange(c.range, dur);
          direct.push((d) => { restyle(d, c.style, r); });
        } else { rerun = true; opts.style = c.style; }
        break;
      case 'toggle':
        if (c.what === 'subtitles') { if (c.on) openSubtitles = true; else direct.push((d) => { d.clips = d.clips.filter((x) => !x.autoSub); }); break; }
        if (c.what === 'beat') { opts.beatSync = c.on; rerun = hasDirector; break; }
        if (c.what === 'zooms') {
          opts.zooms = c.on;
          direct.push((d) => mainClips(d).forEach((x, i) => {
            if (getAsset(x.assetId)?.kind === 'image') { if (!c.on) x.kenBurns = undefined; else x.kenBurns ??= (['zoomin', 'panright', 'zoomout', 'panleft'] as const)[i % 4]; }
            else if (!c.on) x.keyframes = undefined;
            else if (!x.keyframes?.length) x.keyframes = punch(x.duration, opts.style === 'dynamisch' && i % 2 === 0);
          }));
        }
        if (c.what === 'transitions') {
          opts.transitions = c.on;
          direct.push((d) => mainClips(d).forEach((x, i) => {
            if (!c.on) x.transitionIn = undefined;
            else if (i > 0 && !x.transitionIn && i % (opts.style === 'ruhig' ? 1 : 2) === 0) x.transitionIn = { type: TR[opts.style][i % TR[opts.style].length] as any, duration: Math.min(0.45, x.duration / 2) };
          }));
        }
        if (c.what === 'sfx') {
          opts.sfx = c.on;
          if (!c.on) direct.push((d) => { d.clips = d.clips.filter((x) => !(x.track === 'sfx' && x.ai)); });
          else {
            const wh = (await db.assets.where('[category+sub]').equals(['sfx', 'whoosh']).toArray()).slice(0, 4);
            wh.forEach(putAsset);
            direct.push((d) => {
              d.clips = d.clips.filter((x) => !(x.track === 'sfx' && x.ai));
              const v = mainClips(d);
              const cuts = v.slice(1).map((x) => x.start);
              const s = sfxClips(cuts, wh.map((a) => ({ id: a.id, duration: a.duration ?? 0.8 })), opts.style, new Set(v.filter((x) => x.transitionIn).map((x) => x.start)));
              s.forEach((x) => (x.ai = true));
              d.clips.push(...s);
            });
          }
        }
        break;
      case 'scene':
        direct.push((d) => {
          const v = mainClips(d);
          const list = c.idx === 'all' ? v : c.idx === 'current'
            ? [v.find((x) => x.id === useProject.getState().selectedId) ?? v.find((x) => st.time >= x.start && st.time < x.start + x.duration) ?? v[0]]
            : [c.idx === -1 ? v.at(-1) : v[c.idx - 1]];
          if (!list[0]) throw new Error(`Szene ${c.idx} gibt es nicht (es sind ${v.length})`);
          for (const x of list) {
            if (!x) continue;
            const want = c.delta !== undefined ? x.duration + c.delta : x.duration * (c.factor ?? 1);
            x.duration = +Math.max(0.3, Math.min(maxDurationFor(x), want)).toFixed(3);
            if (x.keyframes?.length) x.keyframes = x.keyframes.map((k, i, a) => (i === a.length - 1 ? { ...k, t: x.duration } : k));
          }
          packMainTrack(d);
        });
        break;
      case 'music':
        if (c.op === 'louder' || c.op === 'quieter') {
          const f = c.op === 'louder' ? 1.4 : 0.65;
          direct.push((d) => d.clips.forEach((x) => { if (x.track === 'music') { x.volume = +Math.min(2, x.volume * f).toFixed(2); x.volumeKeys = x.volumeKeys?.map((k) => ({ ...k, v: Math.min(2, k.v * f) })); } }));
        } else if (c.op === 'remove') {
          opts.music = 'none';
          direct.push((d) => { d.clips = d.clips.filter((x) => x.track !== 'music'); });
        } else {
          const choice = c.op === 'mood' ? c.mood! : 'auto';
          opts.music = choice;
          const m = await pickMusic(choice, opts.style, dur, Date.now() % 9973, curMusic?.assetId);
          if (!m) throw new Error(c.op === 'mood' ? `Keine Musik mit Stimmung „${c.mood}“ im Data Center` : 'Keine andere Musik im Data Center');
          putAsset(m);
          opts.music = 'id:' + m.id;
          done[done.length - 1] += `: ${m.title}`;
          direct.push((d) => {
            const old = d.clips.find((x) => x.track === 'music' && x.ai);
            d.clips = d.clips.filter((x) => !(x.track === 'music' && (x.ai || x.id === curMusic?.id)));
            const v = projectDuration({ ...d, clips: d.clips.filter((x) => x.track !== 'sfx') });
            const speech: [number, number][] = mainClips(d).filter((x) => x.volume >= 0.9 && getAsset(x.assetId)?.kind === 'video').map((x) => [x.start, x.start + x.duration]);
            const mc = musicClip(m.id, m.duration ?? v, v, speech, d.clips.some((x) => x.track === 'voice'));
            if (old) mc.volume = old.volume;
            mc.ai = true;
            d.clips.push(mc);
          });
        }
        break;
      case 'cut':
        if (c.sec >= dur - 0.3) throw new Error(`Das Video ist nur ${dur.toFixed(1)} s lang`);
        direct.push((d) => { const L = projectDuration(d); cutRange(d, c.side === 'start' ? 0 : L - c.sec, c.side === 'start' ? c.sec : L); });
        break;
      case 'trans': direct.push((d) => { editTransition(d, c.idx, c.op); }); break;
      case 'textpos': direct.push((d) => { if (!moveTexts(d, c.dy, c.subs)) throw new Error('Im Projekt gibt es keine Texte oder Untertitel'); }); break;
      case 'pauses': pauses = true; break;
      case 'version': newVersion = true; break;
      case 'only': scopes.push(...c.scopes); break;
      case 'title':
        opts.title = c.text;
        direct.push((d) => {
          d.clips = d.clips.filter((x) => !(x.track === 'text' && x.ai));
          const t = titleClip(c.text, opts.style); t.ai = true; d.clips.push(t);
        });
        break;
    }
  }

  const apply = (d: ProjectData) => {
    for (const f of direct) f(d);
    fitMusic(d);
    if (d.aiDirector) d.aiDirector = { ...opts } as Record<string, unknown>;
  };
  if (rerun) {
    await runDirector(opts, onP, undefined, (d) => { for (const f of direct) f(d); fitMusic(d); });
  } else if (direct.length) {
    // Zuerst an einer Kopie prüfen (Fehler → nichts geändert), dann in einem Schritt übernehmen
    apply(JSON.parse(JSON.stringify(st.project.data)));
    useProject.getState().commit(apply);
  }
  if (pauses) {
    // Stille im Voiceover entfernen; ohne Voiceover im Originalton der Videos
    const d0 = useProject.getState().project!.data;
    const voice = d0.clips.filter((x) => x.track === 'voice');
    const list = voice.length ? voice : d0.clips.filter((x) => x.track === 'video' && x.volume > 0 && getAsset(x.assetId)?.kind === 'video');
    let total = 0;
    for (const x of list) {
      const cur = useProject.getState().project!.data.clips.find((y) => y.id === x.id);
      if (!cur) continue;
      onP?.(0, 'Pausen werden gesucht …');
      try { total += await removeSilence(cur, { minSilence: 0.7 }); } catch { /* stummer Clip */ }
    }
    done[done.findIndex((t) => t.startsWith('Lange Pausen'))] = total > 0.05 ? `${total.toFixed(1).replace('.', ',')} s Pausen entfernt` : 'Keine langen Pausen gefunden';
  }
  if (openSubtitles) useUI.getState().setModal('subtitles');
  return { done, unknown: false, openSubtitles, newVersion, scopes: scopes.length ? scopes : undefined };
}

export const EXAMPLES = [
  'Mach das Video 30 Sekunden lang',
  'Tausch die Musik',
  'Den Anfang dynamischer',
  'Szene 2 um 1 Sekunde länger',
  'Musik leiser',
  'Epischere Musik',
  'Keine Zooms',
  'Ab 10 Sekunden ruhiger',
  'Untertitel an',
  'Titel: Unsere Kreuzfahrt',
  'Andere Variante',
  'Kürze die ersten 2 Sekunden',
  'Den zweiten Übergang weicher',
  'Untertitel etwas nach oben',
  'Entferne alle längeren Pausen',
  'Diese Szene dynamischer',
  'Zweite Version mit schnellerem Schnitt',
];
export type { Cmd };
