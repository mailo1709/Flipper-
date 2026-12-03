// Teleprompter: Skript in Abschnitte teilen, Aufnahmen (Takes) je Abschnitt verwalten (rein, testbar)
import { uid } from '../types';

export interface Take { assetId: string; kind: 'audio' | 'video'; dur: number; at: number }
export interface PrompterSection { id: string; text: string; takes: Take[]; chosen?: number }
export interface PrompterState { script: string; mode: 'satz' | 'absatz'; sections: PrompterSection[] }

export function splitScriptText(script: string, mode: 'satz' | 'absatz'): string[] {
  const t = script.replace(/\r/g, '').trim();
  if (!t) return [];
  if (mode === 'absatz') return t.split(/\n\s*\n|\n(?=#)/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return t.replace(/\n+/g, ' \n').split(/(?<=[.!?…])\s+|\n/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 1);
}

/** Neues Skript übernehmen – Abschnitte mit gleichem Text behalten ihre Aufnahmen */
export function syncSections(old: PrompterSection[], script: string, mode: 'satz' | 'absatz'): PrompterSection[] {
  const pool = [...old];
  return splitScriptText(script, mode).map((text) => {
    const i = pool.findIndex((s) => s.text === text);
    if (i >= 0) return pool.splice(i, 1)[0];
    return { id: uid(), text, takes: [] };
  });
}

export const chosenTake = (s: PrompterSection): Take | undefined => (s.takes.length ? s.takes[Math.min(s.chosen ?? s.takes.length - 1, s.takes.length - 1)] : undefined);

export function progress(sections: PrompterSection[]): { done: number; total: number; seconds: number } {
  const done = sections.filter((s) => s.takes.length).length;
  return { done, total: sections.length, seconds: sections.reduce((t, s) => t + (chosenTake(s)?.dur ?? estimateSeconds(s.text)), 0) };
}

/** Geschätzte Sprechzeit (ca. 2,5 Wörter pro Sekunde) */
export const estimateSeconds = (text: string) => Math.max(1, text.split(/\s+/).filter(Boolean).length / 2.5);

/** Stille am Anfang und Ende einer Aufnahme abschneiden (Sprechpausen) */
export function trimToSpeech(speech: [number, number][], dur: number, pad = { lead: 0.12, tail: 0.25 }): { inPoint: number; dur: number } {
  if (!speech.length) return { inPoint: 0, dur };
  const s = Math.max(0, speech[0][0] - pad.lead);
  const e = Math.min(dur, speech[speech.length - 1][1] + pad.tail);
  return e - s > 0.3 ? { inPoint: +s.toFixed(3), dur: +(e - s).toFixed(3) } : { inPoint: 0, dur };
}
