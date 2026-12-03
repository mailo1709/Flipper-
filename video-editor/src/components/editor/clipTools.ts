// Werkzeuge je nach Clip-Art (wird in späteren Etappen erweitert)
import type { Clip } from '../../types';

/** tone: gezielte Akzentfarbe (cut = Schneiden/Zuschneiden, danger = Löschen) */
export interface ClipTool { id: string; icon: string; label: string; action?: (c: Clip) => void; tone?: 'cut' | 'danger' }
export const toneClass = (t?: ClipTool['tone']) => (t === 'cut' ? '!text-cut' : t === 'danger' ? '!text-hot' : '')
const extra: ((c: Clip, kind?: string) => ClipTool[])[] = [];
export function registerClipTools(fn: (c: Clip, kind?: string) => ClipTool[]) { extra.push(fn); }

export function clipTools(c: Clip, kind?: string): ClipTool[] {
  const t: ClipTool[] = [];
  const visual = c.track === 'video' || c.track === 'overlay';
  const audible = c.track === 'voice' || c.track === 'music' || c.track === 'sfx' || kind === 'video';
  if (c.text) {
    t.push({ id: 'clip-text', icon: '✎', label: 'Text' }, { id: 'clip-textstyle', icon: 'Aa', label: 'Stil' }, { id: 'clip-anim', icon: '✧', label: 'Animation' });
  }
  t.push({ id: 'clip-basic', icon: '↔', label: 'Länge' });
  if (c.track === 'adjust') {
    // Effekt-Ebene: wirkt auf alles darunter
    t.push({ id: 'clip-filter', icon: '◐', label: 'Filter' }, { id: 'clip-adjust', icon: '◑', label: 'Stärke' });
  }
  if (audible) t.push({ id: 'clip-volume', icon: '🔊', label: 'Lautstärke' });
  if (audible || kind === 'video') t.push({ id: 'clip-speed', icon: '⏩', label: 'Tempo' });
  if (visual) {
    t.push({ id: 'clip-filter', icon: '◐', label: 'Filter' }, { id: 'clip-motion', icon: '⤢', label: 'Bewegung' });
    if (c.track === 'video') t.push({ id: 'clip-transition', icon: '⧉', label: 'Übergang' });
    if (c.track === 'overlay') t.push({ id: 'clip-overlay', icon: '◩', label: 'Mischen' });
  }
  for (const f of extra) t.push(...f(c, kind));
  return t;
}
