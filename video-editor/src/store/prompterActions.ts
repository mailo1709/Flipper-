// Teleprompter-Aufnahmen verwalten und in die Timeline legen (ein Rückgängig-Schritt je Aktion)
import type { Clip } from '../types';
import { uid } from '../types';
import { useProject } from './projectStore';
import { getAsset, loadAssets } from '../engine/assets';
import { monoSamples } from '../library/ai/sources';
import { speechSegments } from '../library/ai/analysis';
import { chosenTake, syncSections, trimToSpeech, type PrompterState, type Take } from '../prompter/sections';

const EMPTY: PrompterState = { script: '', mode: 'satz', sections: [] };
export const prompterOf = (): PrompterState => useProject.getState().project?.data.prompter ?? EMPTY;

export function setScript(script: string, mode: 'satz' | 'absatz') {
  useProject.getState().commit((d) => {
    const old = d.prompter ?? EMPTY;
    d.prompter = { script, mode, sections: syncSections(old.sections, script, mode) };
  });
}

export function addTake(sectionId: string, take: Take) {
  useProject.getState().commit((d) => {
    const s = d.prompter?.sections.find((x) => x.id === sectionId);
    if (s) { s.takes.push(take); s.chosen = s.takes.length - 1; }
  });
}

export function chooseTake(sectionId: string, idx: number) {
  useProject.getState().commit((d) => {
    const s = d.prompter?.sections.find((x) => x.id === sectionId);
    if (s) s.chosen = idx;
  });
}

export function deleteTake(sectionId: string, idx: number) {
  useProject.getState().commit((d) => {
    const s = d.prompter?.sections.find((x) => x.id === sectionId);
    if (!s) return;
    s.takes.splice(idx, 1);
    s.chosen = s.takes.length ? Math.min(s.chosen ?? 0, s.takes.length - 1) : undefined;
  });
}

/**
 * Gewählte Aufnahmen der Reihe nach in die Timeline legen (Ton → Voiceover-Spur, Video → Hauptspur).
 * Vorherige Teleprompter-Clips werden ersetzt. Optional Stille am Anfang/Ende jeder Aufnahme abschneiden.
 */
export async function placeTakes(o: { trim: boolean; gap: number; at?: number }, onP?: (p: number) => void): Promise<number> {
  const st = useProject.getState();
  const pr = st.project?.data.prompter;
  if (!pr) throw new Error('Kein Skript im Teleprompter');
  const list = pr.sections.map((s) => ({ s, t: chosenTake(s) })).filter((x) => x.t);
  if (!list.length) throw new Error('Noch keine Aufnahmen');
  await loadAssets(list.map((x) => x.t!.assetId));
  const clips: Clip[] = [];
  let t = o.at ?? 0;
  for (let i = 0; i < list.length; i++) {
    const { s, t: take } = list[i] as { s: typeof list[0]['s']; t: Take };
    onP?.(i / list.length);
    const a = getAsset(take.assetId);
    if (!a) continue;
    let cut = { inPoint: 0, dur: a.duration ?? take.dur };
    if (o.trim) { try { const { x, sr } = await monoSamples(a); cut = trimToSpeech(speechSegments(x, sr, { minSilence: 0.3 }), cut.dur); } catch { /* ohne Ton */ } }
    const track = take.kind === 'video' ? 'video' : 'voice';
    clips.push({ id: uid(), track, start: +t.toFixed(3), duration: cut.dur, assetId: a.id, inPoint: cut.inPoint, speed: 1, volume: 1, fadeIn: 0.02, fadeOut: 0.05, take: s.id });
    t += cut.dur + o.gap;
  }
  useProject.getState().commit((d) => { d.clips = d.clips.filter((c) => !c.take).concat(clips); });
  onP?.(1);
  return clips.length;
}
