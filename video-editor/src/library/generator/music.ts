// Hintergrundmusik selbst erzeugen: kleine Songs je Stimmung (Akkorde, Bass, Schlagzeug, Melodie) – frei nutzbar
import { Biquad, Rng, SR, adsr, finish, mtof, osc, reverb, stereo, type Stereo, type Wave } from './synth';

export interface MusicSpec { id: string; name: string; mood: string; seed: number; bpm: number; tags: string[] }

interface Mood {
  mood: string; label: string; bpm: [number, number]; minor: boolean; progs: number[][];
  drums: 'none' | 'lofi' | 'pop' | 'four' | 'epic' | 'pulse'; padCut: number; lead: Wave | null; arp: boolean; swing: number; tags: string[]; names: string[];
}
const MOODS: Mood[] = [
  { mood: 'chill', label: 'Lo-Fi', bpm: [72, 88], minor: false, progs: [[2, 5, 1, 6], [4, 3, 6, 2], [1, 6, 4, 5]], drums: 'lofi', padCut: 1400, lead: 'tri', arp: false, swing: 0.12, tags: ['lofi', 'entspannt', 'chill'], names: ['Kaffee an Deck', 'Sonnenstunde', 'Hafenlichter', 'Leichte Brise', 'Abendrot'] },
  { mood: 'lustig', label: 'Fröhlich', bpm: [112, 128], minor: false, progs: [[1, 5, 6, 4], [1, 4, 5, 4], [4, 1, 5, 6]], drums: 'pop', padCut: 3000, lead: 'square', arp: true, swing: 0, tags: ['happy', 'fröhlich', 'sommer'], names: ['Gute Laune', 'Strandtag', 'Sonnenschein', 'Hüpfen', 'Urlaubsstart'] },
  { mood: 'episch', label: 'Episch', bpm: [84, 100], minor: true, progs: [[1, 6, 3, 7], [1, 4, 6, 5], [6, 4, 1, 5]], drums: 'epic', padCut: 2500, lead: 'saw', arp: true, swing: 0, tags: ['episch', 'cinematic', 'trailer'], names: ['Aufbruch', 'Ozean der Helden', 'Horizont', 'Titanen', 'Große Fahrt'] },
  { mood: 'spannend', label: 'Spannend', bpm: [96, 110], minor: true, progs: [[1, 1, 6, 5], [1, 2, 1, 7], [1, 6, 1, 7]], drums: 'pulse', padCut: 900, lead: null, arp: true, swing: 0, tags: ['spannung', 'thriller', 'mystery'], names: ['Verfolgung', 'Countdown', 'Das Geheimnis', 'Schatten', 'Ermittlung'] },
  { mood: 'traurig', label: 'Traurig', bpm: [64, 76], minor: true, progs: [[1, 6, 3, 7], [6, 4, 1, 5], [1, 4, 6, 5]], drums: 'none', padCut: 1200, lead: 'sine', arp: true, swing: 0, tags: ['traurig', 'emotional', 'klavier'], names: ['Abschied', 'Regentropfen', 'Erinnerung', 'Leere Bucht', 'Nachts allein'] },
  { mood: 'horror', label: 'Horror', bpm: [60, 70], minor: true, progs: [[1, 2, 1, 2], [1, 6, 1, 5]], drums: 'none', padCut: 600, lead: null, arp: false, swing: 0, tags: ['horror', 'gruselig', 'dunkel'], names: ['Kajüte 13', 'Nebel', 'Das Flüstern', 'Unter Deck', 'Geisterschiff'] },
  { mood: 'elektronisch', label: 'Elektronisch', bpm: [120, 128], minor: true, progs: [[1, 6, 3, 7], [6, 4, 1, 5], [1, 7, 6, 7]], drums: 'four', padCut: 2200, lead: 'saw', arp: true, swing: 0, tags: ['edm', 'electro', 'party', 'tanzen'], names: ['Pool-Party', 'Neon-Deck', 'Mitternacht', 'Bass am Bug', 'Lichtshow'] },
];

export const MUSIC_TRACKS_PER_MOOD = 5;
export function musicSpecs(): MusicSpec[] {
  const out: MusicSpec[] = [];
  MOODS.forEach((m, mi) => {
    for (let i = 0; i < MUSIC_TRACKS_PER_MOOD; i++) {
      const seed = 7919 * (mi + 1) + 131 * (i + 1);
      const r = new Rng(seed);
      const bpm = Math.round(r.range(m.bpm[0], m.bpm[1]));
      out.push({ id: `gmus-${m.mood}-${i + 1}`, name: m.names[i % m.names.length], mood: m.mood, seed, bpm, tags: ['generiert', m.label.toLowerCase(), ...m.tags] });
    }
  });
  return out;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
/** Akkord-Stufe (1..7) → MIDI-Noten (Dreiklang + Septime bei Lo-Fi) */
function chord(root: number, scale: number[], deg: number, seventh: boolean): number[] {
  const n = (k: number) => root + scale[(deg - 1 + k) % 7] + 12 * Math.floor((deg - 1 + k) / 7);
  return seventh ? [n(0), n(2), n(4), n(6)] : [n(0), n(2), n(4)];
}

function addNote(buf: Stereo, t0: number, len: number, midi: number, wave: Wave, gain: number, a: number, d: number, s: number, rel: number, detune = 0, pan = 0) {
  const start = Math.floor(t0 * SR), n = Math.floor((len + rel) * SR), f = mtof(midi);
  let p1 = Math.random(), p2 = Math.random();
  const gl = gain * (1 - Math.max(0, pan)), gr = gain * (1 + Math.min(0, pan));
  for (let i = 0; i < n && start + i < buf.L.length; i++) {
    const t = i / SR, e = adsr(t, len, a, d, s, rel);
    if (e <= 0 && t > len) break;
    p1 += f / SR; p2 += (f * (1 + detune)) / SR;
    const v = (detune ? (osc(wave, p1) + osc(wave, p2)) * 0.5 : osc(wave, p1)) * e;
    buf.L[start + i] += v * gl; buf.R[start + i] += v * gr;
  }
}
function piano(buf: Stereo, t0: number, midi: number, gain: number, decay = 1.6) {
  const start = Math.floor(t0 * SR), n = Math.floor(decay * SR), f = mtof(midi);
  for (let i = 0; i < n && start + i < buf.L.length; i++) {
    const t = i / SR;
    const v = (Math.sin(2 * Math.PI * f * t) + 0.45 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 3) + 0.2 * Math.sin(6 * Math.PI * f * t) * Math.exp(-t * 6)) * Math.exp(-t * 2.2 / decay) * Math.min(1, t / 0.003) * gain;
    buf.L[start + i] += v; buf.R[start + i] += v;
  }
}
function drum(buf: Stereo, r: Rng, t0: number, kind: 'kick' | 'snare' | 'hat' | 'tom' | 'clap', gain: number) {
  const start = Math.floor(t0 * SR);
  const len = kind === 'hat' ? 0.06 : kind === 'kick' ? 0.35 : kind === 'tom' ? 0.6 : 0.22;
  const n = Math.floor(len * SR);
  const hp = new Biquad('hp'); hp.set(kind === 'hat' ? 7000 : 1200);
  let ph = 0;
  for (let i = 0; i < n && start + i < buf.L.length; i++) {
    const t = i / SR;
    let v = 0;
    if (kind === 'kick') { ph += (45 + 110 * Math.exp(-t * 35)) / SR; v = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 9); }
    else if (kind === 'tom') { ph += (70 + 60 * Math.exp(-t * 12)) / SR; v = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 5) + (r.next() * 2 - 1) * 0.1 * Math.exp(-t * 20); }
    else if (kind === 'snare') { ph += 190 / SR; v = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 25) * 0.6 + hp.run(r.next() * 2 - 1) * Math.exp(-t * 16); }
    else if (kind === 'clap') { const burst = t < 0.03 ? (Math.floor(t / 0.01) % 2 ? 0.4 : 1) : 1; v = hp.run(r.next() * 2 - 1) * Math.exp(-t * 18) * burst; }
    else v = hp.run(r.next() * 2 - 1) * Math.exp(-t * 60);
    buf.L[start + i] += v * gain; buf.R[start + i] += v * gain * (kind === 'hat' ? 0.8 : 1);
  }
}
function lowpass(b: Stereo, cut: (t: number) => number) {
  const fl = new Biquad('lp', 0.9), fr = new Biquad('lp', 0.9);
  for (let i = 0; i < b.L.length; i++) { const c = cut(i / SR); fl.set(c); fr.set(c); b.L[i] = fl.run(b.L[i]); b.R[i] = fr.run(b.R[i]); }
}
function mixInto(out: Stereo, b: Stereo, g: number) { for (let i = 0; i < out.L.length; i++) { out.L[i] += b.L[i] * g; out.R[i] += b.R[i] * g; } }

/** Einen Song berechnen (ca. 40–60 s, endet mit Ausklang) */
export function renderMusic(sp: MusicSpec, bars = 16): Stereo {
  const m = MOODS.find((x) => x.mood === sp.mood) ?? MOODS[0];
  const r = new Rng(sp.seed);
  const beat = 60 / sp.bpm, bar = beat * 4;
  const total = bars * bar + 3;
  const scale = m.minor ? MINOR : MAJOR;
  const root = 48 + Math.floor(r.range(0, 7));
  const prog = r.pick(m.progs);
  const seventh = m.mood === 'chill' || m.mood === 'traurig';
  const pad = stereo(total), bass = stereo(total), keys = stereo(total), drums = stereo(total), lead = stereo(total);
  const sw = (k: number) => (k % 2 ? m.swing * beat * 0.5 : 0);
  let melodyNote = root + 12 + scale[Math.floor(r.range(0, 3)) * 2];
  for (let b = 0; b < bars; b++) {
    const t = b * bar, deg = prog[b % prog.length];
    const notes = chord(root, scale, deg, seventh);
    const intro = b < 2, outro = b >= bars - 2, mid = b >= 4 && b < bars - 2;
    // Flächen
    for (const n of notes) addNote(pad, t, bar * 0.98, n + 12, m.mood === 'horror' ? 'saw' : 'saw', 0.09, m.mood === 'chill' ? 0.08 : 0.4, 0.3, 0.8, 0.6, 0.006, (n % 3 - 1) * 0.3);
    // Bass
    if (!intro || m.drums === 'none') {
      const pat = m.drums === 'four' || m.drums === 'pulse' ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * 0.5) : m.drums === 'pop' ? [0, 1.5, 2, 3] : [0, 2.5];
      for (const p of pat) addNote(bass, t + p * beat, m.drums === 'pulse' ? beat * 0.4 : beat * 0.9, notes[0] - 12, m.mood === 'elektronisch' ? 'saw' : 'sine', 0.45, 0.005, 0.1, 0.7, 0.08);
    }
    // Klavier / Arpeggio
    if (m.arp && !intro) {
      const steps = m.drums === 'four' || m.mood === 'spannend' ? 8 : 4;
      for (let k = 0; k < steps; k++) {
        const n = notes[k % notes.length] + 12 + (k >= notes.length ? 12 : 0) * (m.mood === 'episch' ? 1 : 0);
        if (m.mood === 'traurig' || m.mood === 'lustig') piano(keys, t + k * (bar / steps) + sw(k), n, 0.22, m.mood === 'traurig' ? 2.2 : 0.8);
        else addNote(keys, t + k * (bar / steps), bar / steps * 0.7, n, m.mood === 'elektronisch' ? 'square' : 'tri', 0.12, 0.005, 0.08, 0.5, 0.08);
      }
    } else if (m.mood === 'chill' && !intro) {
      for (const [k, n] of notes.entries()) piano(keys, t + k * 0.03 + sw(1), n + 12, 0.16, 2);
      piano(keys, t + 2.5 * beat + sw(1), notes[1] + 12, 0.12, 1.2);
    }
    // Schlagzeug
    for (let k = 0; k < 8; k++) {
      const tt = t + k * beat * 0.5 + sw(k);
      if (intro && m.drums !== 'four') continue;
      if (outro && b === bars - 1 && k > 0) continue;
      switch (m.drums) {
        case 'lofi': if (k === 0 || k === 5) drum(drums, r, tt, 'kick', 0.8); if (k === 2 || k === 6) drum(drums, r, tt, 'snare', 0.45); drum(drums, r, tt, 'hat', k % 2 ? 0.12 : 0.2); break;
        case 'pop': if (k % 4 === 0 || k === 3) drum(drums, r, tt, 'kick', 0.85); if (k === 2 || k === 6) drum(drums, r, tt, 'clap', 0.5); drum(drums, r, tt, 'hat', 0.18); break;
        case 'four': if (k % 2 === 0) drum(drums, r, tt, 'kick', 0.95); if (!intro && (k === 2 || k === 6)) drum(drums, r, tt, 'clap', 0.45); if (!intro && k % 2) drum(drums, r, tt, 'hat', 0.3); break;
        case 'epic': if (mid && (k === 0 || k === 3 || k === 4)) drum(drums, r, tt, 'tom', 0.9); if (k === 0) drum(drums, r, tt, 'kick', 0.9); if (mid && k === 4) drum(drums, r, tt, 'snare', 0.5); break;
        case 'pulse': if (k === 0 || k === 4) drum(drums, r, tt, 'kick', 0.7); if (mid) drum(drums, r, tt, 'hat', 0.15); break;
      }
    }
    // Melodie (Zufallsweg auf der Tonleiter, wiederholt sich alle 4 Takte)
    if (m.lead && mid) {
      const mr = new Rng(sp.seed * 3 + (b % 4));
      const rhythm = mr.pick([[0, 1, 2, 3], [0, 1.5, 2, 3], [0, 0.5, 1, 2, 3.5], [0, 2]]);
      for (const p of rhythm) {
        const deg = Math.floor(mr.range(-2, 3));
        const idx = Math.max(0, scale.findIndex((x) => (melodyNote - root) % 12 <= x)) + deg;
        melodyNote = root + 12 + Math.floor(idx / 7) * 12 + scale[((idx % 7) + 7) % 7];
        if (melodyNote > root + 31) melodyNote -= 12;
        if (melodyNote < root + 10) melodyNote += 12;
        addNote(lead, t + p * beat, beat * 0.8, melodyNote + 12, m.lead, 0.12, 0.01, 0.1, 0.6, 0.12, 0.004);
      }
    }
  }
  // Klangfarbe
  lowpass(pad, (t) => m.padCut * (m.mood === 'horror' ? 0.7 + 0.3 * Math.sin(t * 0.3) : 1) * (t < 2 * bar ? 0.5 + 0.5 * (t / (2 * bar)) : 1));
  if (m.mood === 'chill') { lowpass(keys, () => 2200); lowpass(drums, () => 6000); }
  const out = stereo(total);
  mixInto(out, pad, m.mood === 'horror' ? 1.6 : 1); mixInto(out, bass, 0.9); mixInto(out, keys, 1); mixInto(out, drums, 0.9); mixInto(out, lead, 0.8);
  if (m.mood === 'chill') { const nr = new Rng(sp.seed + 1); for (let i = 0; i < out.L.length; i++) { const c = (nr.next() < 0.0004 ? 0.08 : 0) + (nr.next() * 2 - 1) * 0.004; out.L[i] += c; out.R[i] += c; } }
  reverb(out, m.mood === 'episch' || m.mood === 'horror' || m.mood === 'traurig' ? 0.45 : 0.22, 1.1);
  // Ausblenden am Ende
  const fade = Math.floor(2.5 * SR);
  for (let i = 0; i < fade; i++) { const g = 1 - i / fade; out.L[out.L.length - fade + i] *= g; out.R[out.R.length - fade + i] *= g; }
  return finish(out, 0.85);
}
