// Soundeffekte selbst erzeugen (ohne Internet, ohne Lizenzfragen): Whoosh, Hits, Riser, Klicks, Gaming, Comedy, Atmosphäre, Kreativ-Paket …
import { Biquad, Rng, SR, env, adsr, finish, osc, reverb, stereo, trimSilence, mtof, type Stereo, type Wave } from './synth';

export interface SfxSpec { id: string; name: string; sub: string; type: string; seed: number; tags: string[] }

const TYPES: { type: string; sub: string; name: string; n: number; tags: string[] }[] = [
  { type: 'whoosh', sub: 'whoosh', name: 'Whoosh', n: 12, tags: ['übergang', 'swoosh', 'transition'] },
  { type: 'swipe', sub: 'whoosh', name: 'Wisch kurz', n: 6, tags: ['swipe', 'übergang'] },
  { type: 'hit', sub: 'hit', name: 'Hit', n: 10, tags: ['schlag', 'punch'] },
  { type: 'impact', sub: 'impact', name: 'Cinematic Impact', n: 10, tags: ['boom', 'trailer'] },
  { type: 'riser', sub: 'riser', name: 'Riser', n: 8, tags: ['spannung', 'build up', 'aufbau'] },
  { type: 'downlifter', sub: 'riser', name: 'Downlifter', n: 5, tags: ['abfallen', 'übergang'] },
  { type: 'drop', sub: 'drop', name: 'Bass Drop', n: 6, tags: ['bass', 'sub'] },
  { type: 'click', sub: 'ui', name: 'Klick', n: 6, tags: ['button', 'tippen'] },
  { type: 'pop', sub: 'ui', name: 'Pop', n: 8, tags: ['blase', 'erscheinen'] },
  { type: 'ding', sub: 'ui', name: 'Ding', n: 6, tags: ['glocke', 'bell'] },
  { type: 'notify', sub: 'ui', name: 'Benachrichtigung', n: 6, tags: ['notification', 'nachricht'] },
  { type: 'success', sub: 'ui', name: 'Erfolg', n: 4, tags: ['richtig', 'check'] },
  { type: 'error', sub: 'ui', name: 'Fehler', n: 3, tags: ['falsch', 'buzz'] },
  { type: 'typing', sub: 'ui', name: 'Tippen', n: 4, tags: ['tastatur', 'keyboard'] },
  { type: 'shutter', sub: 'ui', name: 'Kamera-Auslöser', n: 3, tags: ['foto', 'camera'] },
  { type: 'coin', sub: 'gaming', name: 'Münze', n: 4, tags: ['coin', '8 bit', 'retro'] },
  { type: 'jump', sub: 'gaming', name: 'Sprung', n: 4, tags: ['jump', '8 bit'] },
  { type: 'powerup', sub: 'gaming', name: 'Power-Up', n: 4, tags: ['level', '8 bit'] },
  { type: 'laser', sub: 'gaming', name: 'Laser', n: 5, tags: ['pew', 'sci-fi'] },
  { type: 'gameover', sub: 'gaming', name: 'Game Over', n: 3, tags: ['verloren', '8 bit'] },
  { type: 'boing', sub: 'comedy', name: 'Boing', n: 5, tags: ['feder', 'cartoon', 'lustig'] },
  { type: 'slide', sub: 'comedy', name: 'Pfeife rauf/runter', n: 4, tags: ['slide whistle', 'cartoon', 'lustig'] },
  { type: 'rimshot', sub: 'comedy', name: 'Ba-dum-tss', n: 2, tags: ['witz', 'pointe', 'lustig'] },
  { type: 'glitch', sub: 'glitch', name: 'Glitch', n: 8, tags: ['digital', 'störung', 'fehler'] },
  { type: 'stinger', sub: 'horror', name: 'Horror-Stinger', n: 5, tags: ['schreck', 'jumpscare', 'gruselig'] },
  { type: 'drone', sub: 'horror', name: 'Dunkles Brummen', n: 4, tags: ['drone', 'spannung', 'gruselig'] },
  { type: 'heartbeat', sub: 'horror', name: 'Herzschlag', n: 3, tags: ['herz', 'spannung'] },
  { type: 'wind', sub: 'ambience', name: 'Wind', n: 3, tags: ['atmosphäre', 'draußen'] },
  { type: 'ocean', sub: 'ambience', name: 'Meeresrauschen', n: 3, tags: ['wellen', 'meer', 'atmosphäre', 'kreuzfahrt'] },
  { type: 'rain', sub: 'ambience', name: 'Regen', n: 3, tags: ['regen', 'atmosphäre'] },
  { type: 'engine', sub: 'ambience', name: 'Schiffsmotor', n: 2, tags: ['schiff', 'motor', 'brummen', 'kreuzfahrt'] },
  { type: 'room', sub: 'ambience', name: 'Raumklang', n: 2, tags: ['room tone', 'stille'] },
  { type: 'night', sub: 'natur', name: 'Grillen in der Nacht', n: 2, tags: ['nacht', 'insekten', 'sommer'] },
  { type: 'thunder', sub: 'natur', name: 'Donner', n: 3, tags: ['gewitter', 'sturm'] },
  { type: 'birds', sub: 'natur', name: 'Vögel', n: 3, tags: ['vogel', 'zwitschern', 'morgen'] },
  { type: 'drip', sub: 'natur', name: 'Wassertropfen', n: 3, tags: ['tropfen', 'wasser'] },
  // Kreativ-Paket (TikTok-typisch) – hinten angehängt, damit bestehende Sounds gleich bleiben
  { type: 'scratch', sub: 'comedy', name: 'Plattenkratzer', n: 4, tags: ['scratch', 'stopp', 'meme', 'dj'] },
  { type: 'kaching', sub: 'ui', name: 'Ka-ching', n: 3, tags: ['kasse', 'geld', 'cash', 'meme'] },
  { type: 'sparkle', sub: 'ui', name: 'Glitzer', n: 5, tags: ['magie', 'zauber', 'funkeln', 'sparkle'] },
  { type: 'tick', sub: 'ui', name: 'Uhr tickt', n: 3, tags: ['uhr', 'countdown', 'warten', 'spannung'] },
  { type: 'boom', sub: 'hit', name: 'Meme-Boom', n: 4, tags: ['boom', 'bass', 'meme', 'dramatisch'] },
  { type: 'horn', sub: 'comedy', name: 'Tröte', n: 3, tags: ['airhorn', 'party', 'meme', 'hupe'] },
  { type: 'clap', sub: 'comedy', name: 'Applaus', n: 3, tags: ['klatschen', 'publikum', 'jubel'] },
  { type: 'bubble', sub: 'comedy', name: 'Blubb', n: 4, tags: ['blase', 'wasser', 'lustig'] },
  { type: 'reveal', sub: 'riser', name: 'Enthüllung', n: 4, tags: ['reveal', 'vorher nachher', 'aufbau', 'überraschung'] },
  { type: 'tapestop', sub: 'glitch', name: 'Band-Stopp', n: 3, tags: ['tape stop', 'abbremsen', 'stopp', 'übergang'] },
  { type: 'camera-zoom', sub: 'whoosh', name: 'Zoom-Swoosh', n: 4, tags: ['zoom', 'kamera', 'übergang', 'schnell'] },
];

export function sfxSpecs(): SfxSpec[] {
  const out: SfxSpec[] = [];
  TYPES.forEach((t, ti) => {
    for (let i = 0; i < t.n; i++) out.push({ id: `gsfx-${t.type}-${i + 1}`, name: `${t.name} ${i + 1}`, sub: t.sub, type: t.type, seed: 1000 * (ti + 1) + i * 7 + 1, tags: ['generiert', ...t.tags] });
  });
  return out;
}

// ───────── Bausteine ─────────
function noiseSweep(s: Stereo, r: Rng, t0: number, dur: number, f0: number, f1: number, q: number, gain: number, pan0 = 0, pan1 = 0, shape = 0.5) {
  const bL = new Biquad('bp', q), bR = new Biquad('bp', q);
  const a = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n && a + i < s.L.length; i++) {
    const u = i / n;
    const f = f0 * Math.pow(f1 / f0, u);
    bL.set(f); bR.set(f * 1.03);
    const amp = Math.pow(Math.sin(Math.PI * Math.pow(u, shape)), 2) * gain;
    const pan = pan0 + (pan1 - pan0) * u;
    const x = r.next() * 2 - 1, y = r.next() * 2 - 1;
    s.L[a + i] += bL.run(x) * amp * (1 - Math.max(0, pan));
    s.R[a + i] += bR.run(y) * amp * (1 + Math.min(0, pan));
  }
}
function tone(s: Stereo, t0: number, len: number, f0: number, f1: number, wave: Wave, gain: number, a = 0.005, rel = 0.05, curve: 'exp' | 'lin' = 'exp', vib = 0, vibHz = 6) {
  const start = Math.floor(t0 * SR), n = Math.floor((len + rel) * SR);
  let ph = 0;
  for (let i = 0; i < n && start + i < s.L.length; i++) {
    const t = i / SR, u = Math.min(1, t / len);
    const f = (curve === 'exp' ? f0 * Math.pow(f1 / f0, u) : f0 + (f1 - f0) * u) * (1 + vib * Math.sin(2 * Math.PI * vibHz * t));
    ph += f / SR;
    const v = osc(wave, ph) * adsr(t, len, a, 0.01, 1, rel) * gain;
    s.L[start + i] += v; s.R[start + i] += v;
  }
}
function pluck(s: Stereo, t0: number, f: number, decay: number, gain: number, wave: Wave = 'sine', partials = [1, 0.5, 0.25]) {
  const start = Math.floor(t0 * SR), n = Math.floor(decay * 1.2 * SR);
  for (let i = 0; i < n && start + i < s.L.length; i++) {
    const t = i / SR;
    let v = 0;
    partials.forEach((p, k) => { v += osc(wave, f * (k + 1) * t + k * 0.1) * p * Math.exp((-t * (k + 1) * 3) / decay); });
    v *= Math.min(1, t / 0.002) * gain;
    s.L[start + i] += v; s.R[start + i] += v;
  }
}
function noiseBurst(s: Stereo, r: Rng, t0: number, dur: number, lp: number, hp: number, gain: number, decayCurve = 5) {
  const fl = new Biquad('lp'), fh = new Biquad('hp');
  fl.set(lp); fh.set(hp);
  const a = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n && a + i < s.L.length; i++) {
    const v = fh.run(fl.run(r.next() * 2 - 1)) * env(i / SR, 0.001, dur, decayCurve) * gain;
    s.L[a + i] += v; s.R[a + i] += v * 0.95;
  }
}
function kick(s: Stereo, t0: number, f0: number, f1: number, dur: number, gain: number, drive = 1) {
  const a = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  let ph = 0;
  for (let i = 0; i < n && a + i < s.L.length; i++) {
    const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t * 30);
    ph += f / SR;
    const v = Math.tanh(Math.sin(2 * Math.PI * ph) * drive) * env(t, 0.002, dur, 3) * gain;
    s.L[a + i] += v; s.R[a + i] += v;
  }
}
function bed(s: Stereo, r: Rng, lp: number, hp: number, gain: number, mod: (t: number) => number) {
  const fL = new Biquad('lp'), fR = new Biquad('lp'), hL = new Biquad('hp'), hR = new Biquad('hp');
  hL.set(hp); hR.set(hp);
  for (let i = 0; i < s.L.length; i++) {
    const t = i / SR, m = mod(t);
    fL.set(lp * (0.6 + 0.4 * m)); fR.set(lp * (0.6 + 0.4 * m) * 1.05);
    s.L[i] += hL.run(fL.run(r.next() * 2 - 1)) * m * gain;
    s.R[i] += hR.run(fR.run(r.next() * 2 - 1)) * m * gain;
  }
}

/** Einen Soundeffekt berechnen */
export function renderSfx(sp: SfxSpec): Stereo {
  const r = new Rng(sp.seed);
  const v = r.next();
  let s: Stereo;
  switch (sp.type) {
    case 'whoosh': {
      const d = r.range(0.5, 1.4); s = stereo(d + 0.6);
      noiseSweep(s, r, 0, d, r.range(250, 600), r.range(2500, 7000), r.range(1.2, 3), 1, -0.7, 0.7, r.range(0.4, 0.8));
      if (v > 0.5) noiseSweep(s, r, d * 0.1, d * 0.8, 120, 900, 1, 0.5);
      reverb(s, 0.25, 0.7); break;
    }
    case 'swipe': { const d = r.range(0.15, 0.35); s = stereo(d + 0.2); noiseSweep(s, r, 0, d, r.range(1500, 3000), r.range(6000, 10000), 1.5, 1, 0.5, -0.5, 0.3); break; }
    case 'hit': {
      s = stereo(1); kick(s, 0, r.range(160, 260), r.range(40, 60), r.range(0.35, 0.7), 1, r.range(1, 3));
      noiseBurst(s, r, 0, 0.08, 6000, 800, 0.6); if (v > 0.5) noiseBurst(s, r, 0, 0.25, 2500, 200, 0.4, 3);
      reverb(s, 0.15, 0.5); break;
    }
    case 'impact': {
      s = stereo(4); kick(s, 0, 120, r.range(28, 40), r.range(2.5, 3.5), 1, 2);
      noiseBurst(s, r, 0, 1.8, r.range(900, 2000), 30, 0.7, 4);
      tone(s, 0, 2.2, r.range(55, 70), r.range(40, 50), 'saw', 0.15, 0.002, 1);
      reverb(s, 0.45, 1.3); break;
    }
    case 'riser': {
      const d = r.range(2, 4); s = stereo(d + 0.4);
      noiseSweep(s, r, 0, d, 300, r.range(6000, 10000), 1.5, 0.8, -0.3, 0.3, 1.6);
      tone(s, 0, d, r.range(110, 220), r.range(880, 1760), r.pick(['saw', 'square'] as Wave[]), 0.18, d * 0.6, 0.05);
      tone(s, 0, d, r.range(111, 221), r.range(890, 1770), 'saw', 0.12, d * 0.6, 0.05);
      reverb(s, 0.3, 1); break;
    }
    case 'downlifter': {
      const d = r.range(1.2, 2.5); s = stereo(d + 0.8);
      noiseSweep(s, r, 0, d, 8000, 200, 1.2, 0.8, 0.3, -0.3, 0.25);
      tone(s, 0, d, r.range(600, 900), 60, 'sine', 0.3, 0.005, 0.3);
      reverb(s, 0.35, 1.1); break;
    }
    case 'drop': { s = stereo(2.2); tone(s, 0, r.range(1.2, 1.8), r.range(110, 160), r.range(28, 40), 'sine', 1, 0.003, 0.3); for (let i = 0; i < s.L.length; i++) { s.L[i] = Math.tanh(s.L[i] * 2.5); s.R[i] = s.L[i]; } noiseBurst(s, r, 0, 0.05, 5000, 1000, 0.4); break; }
    case 'click': { s = stereo(0.15); noiseBurst(s, r, 0, r.range(0.006, 0.02), r.range(6000, 12000), r.range(1500, 3000), 1, 8); tone(s, 0, 0.01, r.range(1800, 3200), 1500, 'sine', 0.4, 0.0005, 0.01); break; }
    case 'pop': { s = stereo(0.35); tone(s, 0, r.range(0.04, 0.09), r.range(500, 900), r.range(1400, 2400), 'sine', 1, 0.001, 0.06); noiseBurst(s, r, 0, 0.01, 8000, 2000, 0.2); reverb(s, 0.1, 0.4); break; }
    case 'ding': { s = stereo(2.2); const f = mtof(r.pick([72, 74, 76, 79, 81, 84])); pluck(s, 0, f, r.range(1.2, 2), 0.8, 'sine', [1, 0.4, 0.25, 0.12]); pluck(s, 0, f * 2.76, 0.4, 0.15); reverb(s, 0.3, 0.9); break; }
    case 'notify': { s = stereo(1.2); const b = r.pick([72, 76, 79, 77]); const iv = r.pick([[0, 7], [0, 4, 7], [7, 0], [0, 5]]); iv.forEach((n, k) => pluck(s, k * 0.11, mtof(b + n), 0.5, 0.7, 'sine', [1, 0.3, 0.1])); reverb(s, 0.25, 0.7); break; }
    case 'success': { s = stereo(1.4); const b = r.pick([67, 69, 72]); [0, 4, 7, 12].forEach((n, k) => pluck(s, k * 0.08, mtof(b + n), 0.6, 0.6, 'tri', [1, 0.2])); reverb(s, 0.3, 0.8); break; }
    case 'error': { s = stereo(0.7); tone(s, 0, 0.18, r.range(140, 200), r.range(120, 180), 'square', 0.4, 0.002, 0.02); tone(s, 0.22, 0.25, r.range(110, 150), r.range(90, 130), 'square', 0.4, 0.002, 0.05); break; }
    case 'typing': { const n = Math.floor(r.range(8, 16)); s = stereo(n * 0.12 + 0.3); let t = 0; for (let i = 0; i < n; i++) { t += r.range(0.06, 0.16); noiseBurst(s, r, t, 0.025, r.range(4000, 9000), r.range(1200, 2500), r.range(0.5, 1), 9); } reverb(s, 0.08, 0.3); break; }
    case 'shutter': { s = stereo(0.5); noiseBurst(s, r, 0, 0.03, 9000, 2000, 1, 8); noiseBurst(s, r, r.range(0.08, 0.14), 0.05, 7000, 1500, 0.8, 7); tone(s, 0.02, 0.06, 300, 250, 'square', 0.1); break; }
    case 'coin': { s = stereo(0.7); const b = r.pick([83, 84, 86, 88]); tone(s, 0, 0.07, mtof(b), mtof(b), 'square', 0.35, 0.001, 0.01); tone(s, 0.07, 0.35, mtof(b + 5), mtof(b + 5), 'square', 0.35, 0.001, 0.2); break; }
    case 'jump': { s = stereo(0.45); tone(s, 0, r.range(0.18, 0.3), r.range(180, 260), r.range(600, 900), 'square', 0.35, 0.002, 0.05); break; }
    case 'powerup': { s = stereo(1); const b = r.pick([60, 62, 64, 65]); for (let k = 0; k < 8; k++) tone(s, k * 0.06, 0.06, mtof(b + [0, 4, 7, 12, 4, 7, 12, 16][k]), mtof(b + [0, 4, 7, 12, 4, 7, 12, 16][k]), 'square', 0.3, 0.001, 0.01); break; }
    case 'laser': { s = stereo(0.6); tone(s, 0, r.range(0.15, 0.35), r.range(1500, 3000), r.range(100, 300), r.pick(['saw', 'square'] as Wave[]), 0.4, 0.001, 0.05); reverb(s, 0.2, 0.6); break; }
    case 'gameover': { s = stereo(1.6); const b = r.pick([67, 64, 62]); [0, -1, -2, -3].forEach((n, k) => tone(s, k * 0.28, 0.26, mtof(b + n * 2), mtof(b + n * 2), 'square', 0.3, 0.002, 0.05, 'exp', 0.01, 8)); break; }
    case 'boing': { s = stereo(1); tone(s, 0, r.range(0.4, 0.7), r.range(90, 140), r.range(250, 400), 'sine', 0.8, 0.002, 0.2, 'exp', 0.12, r.range(14, 22)); break; }
    case 'slide': { const up = r.next() > 0.5; s = stereo(1.2); tone(s, 0, r.range(0.6, 0.9), up ? 500 : 1800, up ? 1800 : 450, 'sine', 0.6, 0.02, 0.1, 'exp', 0.015, 6); break; }
    case 'rimshot': { s = stereo(1.6); kick(s, 0, 300, 180, 0.15, 0.6); kick(s, 0.18, 220, 120, 0.2, 0.7); noiseBurst(s, r, 0.42, 0.9, 11000, 5000, 0.6, 3); kick(s, 0.42, 90, 45, 0.3, 0.8); reverb(s, 0.15, 0.5); break; }
    case 'glitch': {
      s = stereo(r.range(0.5, 1.1)); let t = 0;
      while (t < s.L.length / SR - 0.05) {
        const d = r.range(0.015, 0.08);
        if (r.next() > 0.4) tone(s, t, d, r.range(80, 4000), r.range(80, 4000), r.pick(['square', 'saw'] as Wave[]), 0.35, 0.0005, 0.002);
        else noiseBurst(s, r, t, d, r.range(2000, 12000), r.range(100, 2000), 0.6, 1);
        t += d + r.range(0, 0.04);
      }
      // Bit-Reduktion
      const steps = r.range(6, 16), hold = Math.floor(r.range(2, 8));
      for (let i = 0; i < s.L.length; i++) { const k = i - (i % hold); s.L[i] = Math.round(s.L[k] * steps) / steps; s.R[i] = Math.round(s.R[k] * steps) / steps; }
      break;
    }
    case 'stinger': {
      s = stereo(4); const b = r.pick([48, 50, 52]);
      for (const n of [0, 1, 6, 11, 13]) { tone(s, 0, 1.6, mtof(b + n) * 0.995, mtof(b + n) * 1.01, 'saw', 0.12, 0.01, 1.5); tone(s, 0, 1.6, mtof(b + n) * 1.006, mtof(b + n), 'saw', 0.1, 0.01, 1.5); }
      noiseBurst(s, r, 0, 1.2, 3000, 100, 0.5, 3); kick(s, 0, 80, 35, 2, 0.8, 2); reverb(s, 0.6, 1.4); break;
    }
    case 'drone': {
      s = stereo(10); const f = r.range(45, 70);
      tone(s, 0, 9.5, f, f * 0.98, 'saw', 0.25, 2, 0.5); tone(s, 0, 9.5, f * 1.012, f, 'saw', 0.25, 2, 0.5); tone(s, 0, 9.5, f * 1.5, f * 1.48, 'sine', 0.15, 3, 0.5);
      const lp = new Biquad('lp'); for (let i = 0; i < s.L.length; i++) { lp.set(300 + 200 * Math.sin(i / SR * 0.4)); s.L[i] = lp.run(s.L[i]); s.R[i] = s.L[i] * 0.9 + s.R[i] * 0.1; }
      bed(s, r, 600, 40, 0.15, (t) => 0.5 + 0.5 * Math.sin(t * 0.7)); reverb(s, 0.5, 1.3); break;
    }
    case 'heartbeat': { const bpm = r.range(60, 110); const beat = 60 / bpm; s = stereo(beat * 8); for (let k = 0; k < 8; k++) { kick(s, k * beat, 90, 45, 0.18, 1, 1.5); kick(s, k * beat + 0.22 * beat, 80, 40, 0.15, 0.7, 1.5); } break; }
    case 'wind': { s = stereo(12); const sp = r.range(0.15, 0.4); bed(s, r, r.range(500, 1200), 60, 0.8, (t) => 0.35 + 0.35 * Math.sin(t * sp * 6.28) + 0.3 * Math.sin(t * sp * 2.3 + 1)); break; }
    case 'ocean': { s = stereo(14); const per = r.range(5, 8); bed(s, r, r.range(900, 1600), 80, 0.9, (t) => 0.15 + 0.85 * Math.pow(Math.max(0, Math.sin((t / per) * Math.PI * 2 - 1.2)), 2)); reverb(s, 0.2, 1); break; }
    case 'rain': {
      s = stereo(12); bed(s, r, 9000, 1500, 0.35, () => 0.8);
      const drops = Math.floor(r.range(200, 500)); for (let k = 0; k < drops; k++) noiseBurst(s, r, r.range(0, 11.9), 0.01, 9000, 3000, r.range(0.05, 0.25), 9);
      break;
    }
    case 'engine': {
      s = stereo(12); const f = r.range(28, 40);
      for (const [m, g] of [[1, 0.6], [2, 0.3], [3, 0.2], [4.02, 0.1]]) tone(s, 0, 11.8, f * m, f * m * 1.002, 'sine', g, 1, 0.2);
      bed(s, r, 400, 30, 0.35, (t) => 0.8 + 0.2 * Math.sin(t * f * 0.25)); reverb(s, 0.2, 1); break;
    }
    case 'room': { s = stereo(10); bed(s, r, 1500, 50, 0.12, () => 1); reverb(s, 0.3, 1.2); break; }
    case 'night': {
      s = stereo(12); bed(s, r, 2000, 100, 0.05, () => 1);
      const crickets = Math.floor(r.range(2, 4));
      for (let c = 0; c < crickets; c++) { const f = r.range(3800, 5200), rate = r.range(0.4, 0.9); for (let t = r.range(0, 1); t < 11.5; t += rate) for (let k = 0; k < 3; k++) tone(s, t + k * 0.045, 0.025, f, f, 'sine', 0.12, 0.003, 0.01); }
      reverb(s, 0.3, 1.1); break;
    }
    case 'thunder': { s = stereo(8); noiseBurst(s, r, 0, 0.3, 6000, 200, 0.7, 2); for (let k = 0; k < 5; k++) noiseBurst(s, r, r.range(0.1, 2), r.range(2, 5), r.range(150, 400), 20, r.range(0.6, 1), 2); reverb(s, 0.5, 1.5); break; }
    case 'birds': {
      s = stereo(10); bed(s, r, 3000, 200, 0.03, () => 1);
      for (let k = 0; k < Math.floor(r.range(10, 20)); k++) { const t = r.range(0, 9.5), f = r.range(2500, 5000); const n = Math.floor(r.range(2, 6)); for (let j = 0; j < n; j++) tone(s, t + j * 0.09, 0.06, f * r.range(0.9, 1.2), f * r.range(1.2, 1.6), 'sine', 0.25, 0.005, 0.02, 'exp', 0.02, 30); }
      reverb(s, 0.25, 0.9); break;
    }
    case 'drip': { s = stereo(2); const n = Math.floor(r.range(1, 4)); for (let k = 0; k < n; k++) tone(s, k * r.range(0.3, 0.6), 0.05, r.range(600, 1000), r.range(1500, 2600), 'sine', 0.8, 0.001, 0.08); reverb(s, 0.4, 1); break; }
    case 'scratch': {
      s = stereo(r.range(0.5, 0.9)); const n = Math.floor(r.range(2, 4)); let t = 0;
      for (let k = 0; k < n; k++) { const d = r.range(0.08, 0.18); const up = k % 2 === 0; noiseSweep(s, r, t, d, up ? 400 : 3000, up ? 3000 : 300, 3, 1, 0, 0, 0.5); tone(s, t, d, up ? 200 : 700, up ? 700 : 150, 'saw', 0.25, 0.002, 0.01); t += d + r.range(0.01, 0.04); }
      break;
    }
    case 'kaching': {
      s = stereo(1.6); for (let k = 0; k < 4; k++) noiseBurst(s, r, k * 0.03, 0.04, 9000, 3000, 0.5, 6);
      const b = r.pick([88, 90, 91]); pluck(s, 0.1, mtof(b), 1.1, 0.7, 'sine', [1, 0.6, 0.3, 0.2]); pluck(s, 0.1, mtof(b + 4) * 1.01, 0.9, 0.4, 'sine', [1, 0.5]);
      reverb(s, 0.25, 0.8); break;
    }
    case 'sparkle': {
      s = stereo(1.8); const n = Math.floor(r.range(10, 18)); const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
      for (let k = 0; k < n; k++) pluck(s, (k / n) * r.range(0.6, 1) + r.range(0, 0.05), mtof(84 + scale[Math.max(0, Math.min(scale.length - 1, Math.floor((k / n) * scale.length + r.range(-1, 1))))]), 0.5, 0.35, 'sine', [1, 0.3]);
      noiseSweep(s, r, 0, 1, 4000, 12000, 2, 0.15, -0.5, 0.5, 0.6); reverb(s, 0.45, 1.1); break;
    }
    case 'tick': { const per = r.pick([0.5, 1, 0.25]); s = stereo(per * 8 + 0.2); for (let k = 0; k < 8; k++) { noiseBurst(s, r, k * per, 0.012, 9000, 2500, 0.8, 9); tone(s, k * per, 0.008, k % 2 ? 2200 : 1800, 1600, 'sine', 0.3, 0.0005, 0.01); } reverb(s, 0.1, 0.3); break; }
    case 'boom': {
      s = stereo(3); kick(s, 0, r.range(90, 130), r.range(30, 42), r.range(1.8, 2.6), 1, r.range(2, 4));
      tone(s, 0, 1.5, r.range(45, 60), r.range(35, 45), 'sine', 0.6, 0.003, 0.8);
      for (let i = 0; i < s.L.length; i++) { s.L[i] = Math.tanh(s.L[i] * 2); s.R[i] = s.L[i]; }
      reverb(s, 0.2, 0.9); break;
    }
    case 'horn': {
      s = stereo(1.6); const f = r.range(380, 480); const n = Math.floor(r.range(1, 4)); let t = 0;
      for (let k = 0; k < n; k++) { const d = k === n - 1 ? r.range(0.6, 0.9) : r.range(0.12, 0.2); for (const m of [1, 1.005, 1.5, 2]) tone(s, t, d, f * m, f * m * 0.99, 'saw', 0.12, 0.01, 0.05, 'exp', 0.008, 7); t += d + 0.06; }
      for (let i = 0; i < s.L.length; i++) { s.L[i] = Math.tanh(s.L[i] * 1.8); s.R[i] = Math.tanh(s.R[i] * 1.8); }
      reverb(s, 0.2, 0.8); break;
    }
    case 'clap': {
      const d = r.range(3, 5); s = stereo(d + 1); const n = Math.floor(r.range(150, 300));
      for (let k = 0; k < n; k++) { const t = Math.pow(r.next(), 0.7) * d; noiseBurst(s, r, t, 0.03, r.range(2500, 5000), r.range(600, 1200), r.range(0.15, 0.4) * (1 - (t / d) * 0.6), 7); }
      reverb(s, 0.35, 1.2); break;
    }
    case 'bubble': { s = stereo(0.9); const n = Math.floor(r.range(2, 6)); for (let k = 0; k < n; k++) tone(s, k * r.range(0.07, 0.14), r.range(0.03, 0.06), r.range(300, 600), r.range(900, 1600), 'sine', 0.6, 0.002, 0.03); reverb(s, 0.2, 0.5); break; }
    case 'reveal': {
      const d = r.range(1, 1.8); s = stereo(d + 2);
      noiseSweep(s, r, 0, d, 400, 9000, 1.5, 0.6, -0.4, 0.4, 1.8); tone(s, 0, d, r.range(220, 330), r.range(880, 1320), 'saw', 0.12, d * 0.7, 0.02);
      const b = r.pick([72, 74, 76]); [0, 7, 12, 16].forEach((n) => pluck(s, d, mtof(b + n), 1.6, 0.35, 'sine', [1, 0.4, 0.2]));
      kick(s, d, 120, 45, 0.6, 0.5, 1.5); reverb(s, 0.4, 1.2); break;
    }
    case 'tapestop': { const d = r.range(0.5, 0.9); s = stereo(d + 0.2); const b = r.pick([57, 60, 62]); for (const n of [0, 4, 7]) tone(s, 0, d, mtof(b + n), mtof(b + n) * 0.08, 'saw', 0.2, 0.002, 0.05, 'lin'); kick(s, 0, 100, 40, d, 0.5); break; }
    case 'camera-zoom': { const d = r.range(0.25, 0.5); s = stereo(d + 0.4); noiseSweep(s, r, 0, d, 600, 9000, 2, 1, -0.2, 0.2, 1.4); tone(s, 0, d, r.range(150, 250), r.range(1200, 2000), 'sine', 0.25, 0.01, 0.05); noiseBurst(s, r, d, 0.05, 6000, 1500, 0.4, 6); reverb(s, 0.2, 0.6); break; }
    default: s = stereo(0.5);
  }
  return finish(trimSilence(s, 0.1));
}
