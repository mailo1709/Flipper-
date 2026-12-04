// KI-Regie: aus analysierten Medien einen fertigen Schnitt planen – rein rechnerisch (testbar, ohne Browser).
// Ablauf: Bewertung je Bildprobe → Kandidaten-Abschnitte → beste Auswahl auf Ziellänge → Takt → Clips.
// Erzeugt nur NEUE Clips; Originaldateien werden nie verändert.
import type { Clip, KenBurnsPreset, Keyframe, TransitionType } from '../types';
import { uid } from '../types';
import { defaultText } from '../engine/text';

/** Eine Bildprobe eines Videos (Werte 0..1) */
export interface Sample { t: number; sharp: number; bright: number; motion: number; color: number }
/** Analyse-Ergebnis eines Mediums */
export interface MediaProfile {
  assetId: string;
  kind: 'video' | 'image';
  duration: number;
  /** Reihenfolge (z. B. Aufnahmezeit/Import) */
  order: number;
  samples: Sample[];
  /** Szenenwechsel (Sekunden) */
  cuts: number[];
  /** Abschnitte mit Sprache (Sekunden) */
  speech: [number, number][];
  /** Schlagworte (Titel, Tags, erkannte Dinge) */
  words?: string[];
}

export type Style = 'ruhig' | 'ausgewogen' | 'dynamisch';
export const STYLES: { id: Style; label: string; shot: [number, number]; desc: string }[] = [
  { id: 'ruhig', label: 'Ruhig', shot: [3.2, 5.5], desc: 'lange Einstellungen, weiche Blenden' },
  { id: 'ausgewogen', label: 'Ausgewogen', shot: [1.8, 3.4], desc: 'wie die meisten Reels' },
  { id: 'dynamisch', label: 'Dynamisch', shot: [0.9, 1.9], desc: 'schnelle Schnitte, Zooms, Wischer' },
];

export interface DirectorOpts {
  style: Style;
  /** Ziellänge in Sekunden; 0 = automatisch */
  target: number;
  transitions: boolean;
  zooms: boolean;
  /** Originalton mit Sprache ungeschnitten lassen (ganze Sätze) */
  keepSpeech: boolean;
  /** Takt der Musik (Sekunden ab Musikbeginn) – Schnitte landen auf Schlägen */
  beats?: number[];
  /** Spannender Einstieg: stärkste Szene kurz und knackig an den Anfang */
  hook?: boolean;
  /** Überraschendes Ende: eine aufgesparte starke Szene mit hartem Schnitt zum Schluss */
  twist?: boolean;
}

export interface Shot {
  assetId: string;
  kind: 'video' | 'image';
  inPoint: number;
  dur: number;
  score: number;
  speech: boolean;
  /** Original-Reihenfolge zum Sortieren */
  order: number;
  role?: 'hook' | 'twist';
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Wie „gut“ ist eine Bildprobe? Scharf, gut belichtet, farbig, etwas Bewegung – aber kein Gewackel */
export function scoreSample(s: Sample): number {
  const expo = 1 - Math.min(1, Math.abs(s.bright - 0.5) / 0.42); // zu dunkel/hell → schlecht
  const motion = s.motion < 0.02 ? 0.5 : s.motion < 0.18 ? 1 : Math.max(0, 1 - (s.motion - 0.18) * 3); // Standbild ok, Gewackel schlecht
  return clamp01(0.42 * clamp01(s.sharp) + 0.26 * expo + 0.14 * clamp01(s.color) + 0.18 * motion);
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const overlaps = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];

/** Kandidaten-Abschnitte eines Mediums (nie über einen Szenenwechsel hinweg) */
export function candidates(p: MediaProfile, style: Style, keepSpeech: boolean): Omit<Shot, 'order'>[] {
  const [lo, hi] = STYLES.find((s) => s.id === style)!.shot;
  if (p.kind === 'image') return [{ assetId: p.assetId, kind: 'image', inPoint: 0, dur: (lo + hi) / 2, score: avg(p.samples.map(scoreSample)) || 0.6, speech: false }];
  const out: Omit<Shot, 'order'>[] = [];
  const scoreIn = (s: number, e: number) => avg(p.samples.filter((x) => x.t >= s && x.t < e).map(scoreSample));
  // Sprache: ganze Sätze als Einheit (bis 12 s), damit niemand mitten im Wort abgeschnitten wird
  if (keepSpeech) {
    for (const [s, e] of p.speech) {
      if (e - s < 0.6) continue;
      const end = Math.min(e, s + 12);
      out.push({ assetId: p.assetId, kind: 'video', inPoint: s, dur: end - s, score: Math.min(1, scoreIn(s, end) + 0.25), speech: true });
    }
  }
  const bounds = [0, ...p.cuts.filter((c) => c > 0.2 && c < p.duration - 0.2), p.duration];
  const len = (lo + hi) / 2;
  for (let i = 0; i < bounds.length - 1; i++) {
    const s0 = bounds[i] + 0.15, e0 = bounds[i + 1] - 0.1;
    if (e0 - s0 < Math.min(lo, 0.8)) continue;
    const step = Math.max(len * 0.6, 0.5);
    for (let s = s0; s + Math.min(len, e0 - s0) <= e0 + 1e-6; s += step) {
      const d = Math.min(len, e0 - s0, hi);
      if (keepSpeech && p.speech.some((sp) => overlaps(sp, [s, s + d]))) continue; // Sprache nicht zerstückeln
      out.push({ assetId: p.assetId, kind: 'video', inPoint: +s.toFixed(3), dur: +d.toFixed(3), score: scoreIn(s, s + d), speech: false });
      if (e0 - s0 <= len) break;
    }
  }
  return out;
}

/** Automatische Länge: ca. ein Drittel des guten Materials, 15–60 s (für Social Media) */
export function autoTarget(profiles: MediaProfile[], style: Style): number {
  const total = profiles.reduce((t, p) => t + (p.kind === 'image' ? 3 : p.duration), 0);
  const f = style === 'dynamisch' ? 0.25 : style === 'ruhig' ? 0.4 : 0.32;
  return Math.round(Math.max(Math.min(15, total), Math.min(60, total * f)));
}

/** Beste Abschnitte auswählen: hohe Bewertung, keine Überschneidung, Abwechslung zwischen Medien */
export function chooseShots(profiles: MediaProfile[], o: DirectorOpts): Shot[] {
  const target = o.target > 0 ? o.target : autoTarget(profiles, o.style);
  const all: Shot[] = [];
  for (const p of profiles) for (const c of candidates(p, o.style, o.keepSpeech)) all.push({ ...c, order: p.order });
  // Pro Medium höchstens ein fairer Anteil, damit nicht alles aus einem Clip kommt
  const perAsset = new Map<string, number>();
  const fair = Math.max(1, Math.ceil((target / Math.max(1, profiles.length)) * 1.8));
  const picked: Shot[] = [];
  let total = 0;
  // Zuerst von jedem Medium das beste Stück (jedes Medium soll vorkommen, solange Platz ist)
  const byAsset = new Map<string, Shot[]>();
  for (const s of all) byAsset.set(s.assetId, [...(byAsset.get(s.assetId) ?? []), s]);
  const firsts = [...byAsset.values()].map((l) => [...l].sort((a, b) => b.score - a.score)[0]).sort((a, b) => b.score - a.score);
  const take = (s: Shot) => {
    if (total + s.dur > target + 0.6 && picked.length) return false;
    if (picked.some((x) => x.assetId === s.assetId && overlaps([x.inPoint, x.inPoint + x.dur], [s.inPoint, s.inPoint + s.dur]))) return false;
    if ((perAsset.get(s.assetId) ?? 0) + s.dur > fair && picked.some((x) => x.assetId === s.assetId)) return false;
    picked.push(s); total += s.dur; perAsset.set(s.assetId, (perAsset.get(s.assetId) ?? 0) + s.dur);
    return true;
  };
  for (const s of firsts) { if (s.score < 0.12) continue; take(s); if (total >= target) break; }
  for (const s of [...all].sort((a, b) => b.score - a.score)) { if (total >= target - 0.3) break; if (s.score < 0.12) continue; take(s); }
  // Erzählreihenfolge beibehalten: Medien in Original-Reihenfolge, innerhalb chronologisch
  return arrange(picked.sort((a, b) => a.order - b.order || a.inPoint - b.inPoint), o);
}

/** Dramaturgie: Einstieg (Hook) und überraschendes Ende – die übrigen Szenen bleiben in Erzählreihenfolge */
export function arrange(shots: Shot[], o: Pick<DirectorOpts, 'hook' | 'twist' | 'style'>): Shot[] {
  if (shots.length < 3 || (!o.hook && !o.twist)) return shots;
  const rest = [...shots];
  const best = () => rest.map((s, i) => ({ s, i })).filter((x) => !x.s.speech).sort((a, b) => b.s.score - a.s.score);
  let hook: Shot | undefined, twist: Shot | undefined;
  if (o.hook) {
    const h = best()[0];
    if (h) {
      rest.splice(h.i, 1);
      const max = STYLES.find((x) => x.id === o.style)!.shot[1];
      hook = { ...h.s, dur: +Math.min(h.s.dur, Math.max(0.8, max * 0.8)).toFixed(3), role: 'hook' };
    }
  }
  if (o.twist) {
    // Eine starke Szene aus einem ANDEREN Medium als der Einstieg aufsparen
    const list = best();
    const t = list.find((x) => x.s.assetId !== hook?.assetId) ?? list[0];
    if (t && rest.length > 1) { rest.splice(t.i, 1); twist = { ...t.s, role: 'twist' }; }
  }
  return [...(hook ? [hook] : []), ...rest, ...(twist ? [twist] : [])];
}

/** Schnitte auf Musikschläge legen (Sprach-Abschnitte bleiben unverändert lang) */
export function fitToBeats(shots: Shot[], beats: number[] | undefined): Shot[] {
  if (!beats || beats.length < 4) return shots;
  const out: Shot[] = [];
  let t = 0;
  for (const s of shots) {
    if (s.speech) { out.push(s); t += s.dur; continue; }
    const want = t + s.dur;
    // nächster Schlag zur Wunsch-Endzeit, mindestens 0,5 s Einstellung
    let best = want, bd = Infinity;
    for (const b of beats) { if (b < t + 0.5) continue; const dd = Math.abs(b - want); if (dd < bd) { bd = dd; best = b; } if (b > want + 2) break; }
    const dur = bd < 0.8 ? best - t : s.dur;
    out.push({ ...s, dur: +dur.toFixed(3) });
    t += dur;
  }
  return out;
}

const KB: KenBurnsPreset[] = ['zoomin', 'panright', 'zoomout', 'panleft', 'zoominleft', 'zoominright'];
const TR: Record<Style, TransitionType[]> = {
  ruhig: ['crossfade', 'dissolve', 'fadeblack', 'blur'],
  ausgewogen: ['crossfade', 'slideleft', 'zoomin', 'whipleft', 'lightleak', 'dissolve'],
  dynamisch: ['whipleft', 'zoompunch', 'whipright', 'flashwhite', 'glitch', 'spin360', 'rgbsplit', 'whipup'],
};

export interface PlanResult {
  clips: Clip[];
  duration: number;
  /** Zeitpunkte der Schnitte (für Soundeffekte) */
  cutTimes: number[];
  /** Sprache in der fertigen Timeline (für Musik-Absenkung) */
  speech: [number, number][];
}

/** Ausgewählte Abschnitte → echte Timeline-Clips (Hauptspur), mit Bewegung und Übergängen */
export function shotsToClips(shots: Shot[], o: DirectorOpts, seed = 1): PlanResult {
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const clips: Clip[] = [];
  const cutTimes: number[] = [];
  const speech: [number, number][] = [];
  let t = 0;
  shots.forEach((s, i) => {
    const c: Clip = { id: uid(), track: 'video', start: +t.toFixed(3), duration: s.dur, assetId: s.assetId, inPoint: s.inPoint, speed: 1, volume: s.speech ? 1 : 0.15, fadeIn: 0, fadeOut: 0 };
    if (s.kind === 'image') c.kenBurns = KB[i % KB.length];
    else if (o.zooms && !s.speech) {
      // „Punch-in“: langsames Heranfahren oder (dynamisch) kurzer Zoom-Stoß
      const k = o.style === 'dynamisch' && rnd() < 0.5;
      const z = o.style === 'ruhig' ? 1.06 : k ? 1.18 : 1.1;
      c.keyframes = [
        { t: 0, x: 0.5, y: 0.5, scale: k ? z : 1, rotation: 0, opacity: 1 } as Keyframe,
        { t: +s.dur.toFixed(3), x: 0.5, y: 0.5, scale: k ? 1 : z, rotation: 0, opacity: 1, ease: k ? 'expo' : 'linear' } as Keyframe,
      ];
    }
    if (i > 0 && o.transitions) {
      const every = o.style === 'dynamisch' ? 2 : o.style === 'ruhig' ? 1 : 3;
      if (i % every === 0 || s.kind === 'image') {
        const list = TR[o.style];
        const dur = o.style === 'ruhig' ? 0.7 : o.style === 'dynamisch' ? 0.3 : 0.45;
        c.transitionIn = { type: list[Math.floor(rnd() * list.length)], duration: Math.min(dur, s.dur / 2, (shots[i - 1]?.dur ?? 1) / 2) };
      }
    }
    if (s.role === 'hook' && s.kind === 'video') {
      // Einstieg: sofort Bewegung (Zoom-Stoß), kein Einblenden
      c.keyframes = [{ t: 0, x: 0.5, y: 0.5, scale: 1.22, rotation: 0, opacity: 1 } as Keyframe, { t: +s.dur.toFixed(3), x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1, ease: 'expo' } as Keyframe];
    }
    if (s.role === 'twist' && i > 0) {
      // Überraschung: Blitz-Übergang und Zoom-Stoß
      c.transitionIn = { type: 'flashwhite', duration: Math.min(0.25, s.dur / 3) };
      if (s.kind === 'video') c.keyframes = [{ t: 0, x: 0.5, y: 0.5, scale: 1.3, rotation: 0, opacity: 1 } as Keyframe, { t: +s.dur.toFixed(3), x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1, ease: 'expo' } as Keyframe];
    }
    if (i > 0) cutTimes.push(+t.toFixed(3));
    if (s.speech) speech.push([t, t + s.dur]);
    clips.push(c);
    t += s.dur;
  });
  if (clips.length) { clips[0].fadeIn = o.style === 'ruhig' && !o.hook ? 0.6 : 0; clips[clips.length - 1].fadeOut = 0.6; }
  return { clips, duration: +t.toFixed(3), cutTimes, speech };
}

/** Musik unter das Video legen: passend gekürzt, ausgeblendet, unter Sprache leiser */
export function musicClip(assetId: string, musicDur: number, videoDur: number, speech: [number, number][], hasVoice: boolean): Clip {
  const dur = Math.min(videoDur, musicDur);
  const base = hasVoice || speech.length ? 0.55 : 0.85;
  const keys: { t: number; v: number }[] = [];
  for (const [s, e] of speech) {
    keys.push({ t: Math.max(0, s - 0.3), v: base }, { t: s, v: 0.22 }, { t: e, v: 0.22 }, { t: Math.min(dur, e + 0.4), v: base });
  }
  return { id: uid(), track: 'music', start: 0, duration: +dur.toFixed(3), assetId, inPoint: 0, speed: 1, volume: base, fadeIn: 0.4, fadeOut: Math.min(2, dur / 4), volumeKeys: keys.length ? keys : undefined };
}

/** Kurzer Soundeffekt an einem Schnitt (Whoosh) – höchstens einer alle 2 Sekunden */
export function sfxClips(cutTimes: number[], sfx: { id: string; duration: number }[], style: Style, transitionsAt: Set<number>): Clip[] {
  if (!sfx.length) return [];
  const out: Clip[] = [];
  let last = -Infinity, i = 0;
  for (const t of cutTimes) {
    if (!transitionsAt.has(t) && style !== 'dynamisch') continue;
    if (t - last < 2) continue;
    const s = sfx[i++ % sfx.length];
    const d = Math.min(s.duration, 1.2);
    out.push({ id: uid(), track: 'sfx', start: Math.max(0, +(t - Math.min(0.25, d / 2)).toFixed(3)), duration: d, assetId: s.id, inPoint: 0, speed: 1, volume: 0.45, fadeIn: 0, fadeOut: 0.1 });
    last = t;
  }
  return out;
}

/** Titel am Anfang */
export function titleClip(content: string, style: Style): Clip {
  const text = { ...defaultText('title', content), animIn: style === 'ruhig' ? 'fade' : 'pop', animOut: 'fade' } as Clip['text'];
  return { id: uid(), track: 'text', start: 0.2, duration: style === 'dynamisch' ? 1.8 : 2.6, inPoint: 0, speed: 1, volume: 0, fadeIn: 0, fadeOut: 0, text };
}
