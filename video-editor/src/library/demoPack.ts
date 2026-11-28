// Erzeugt ein kleines Demo-Paket komplett lokal (ohne Internet): Musik-Loops,
// Soundeffekte, Hintergründe und ein Overlay. Gut zum Testen im Flugmodus.
import { db } from '../db/db';
import { writeFile } from '../storage/files';
import { encodeWav } from '../engine/wav';
import { computePeaks, canvasToBlob, makeImageThumb } from './thumbs';
import type { Asset, AssetCategory } from '../types';
import { buildSearch } from './importer';

const SR = 44100;

async function render(seconds: number, build: (ctx: OfflineAudioContext, out: AudioNode) => void) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR);
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  build(ctx, comp);
  return ctx.startRendering();
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number, brown = false) {
  const b = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return b;
}

function tone(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, f: number, t: number, dur: number, vol: number, attack = 0.01) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

const MUSIC: { title: string; sub: string; tags: string[]; secs: number; build: (c: OfflineAudioContext, o: AudioNode) => void }[] = [
  {
    title: 'Demo Chill Pad', sub: 'chill', tags: ['demo', 'pad', 'ruhig'], secs: 32,
    build: (c, o) => {
      const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 59, 64]];
      for (let bar = 0; bar < 8; bar++) for (const n of chords[bar % 4]) tone(c, o, 'triangle', midi(n), bar * 4, 4.2, 0.08, 0.8);
      for (let i = 0; i < 64; i++) tone(c, o, 'sine', midi(chords[Math.floor(i / 8) % 4][i % 4] + 12), i * 0.5, 0.4, 0.05);
    },
  },
  {
    title: 'Demo Spannung', sub: 'spannend', tags: ['demo', 'puls', 'thriller'], secs: 32,
    build: (c, o) => {
      for (let i = 0; i < 128; i++) tone(c, o, 'sawtooth', midi(i % 16 < 12 ? 38 : 41), i * 0.25, 0.2, 0.12);
      for (let i = 0; i < 16; i++) tone(c, o, 'sine', 55, i * 2, 0.6, 0.5, 0.005);
      for (let bar = 0; bar < 4; bar++) tone(c, o, 'triangle', midi(74 + bar), bar * 8, 8, 0.04, 2);
    },
  },
  {
    title: 'Demo Episch', sub: 'episch', tags: ['demo', 'drums', 'cinematic'], secs: 32,
    build: (c, o) => {
      const prog = [[50, 57, 62], [46, 53, 58], [48, 55, 60], [45, 52, 57]];
      for (let bar = 0; bar < 8; bar++) {
        for (const n of prog[bar % 4]) tone(c, o, 'sawtooth', midi(n), bar * 4, 4, 0.05, 0.3);
        for (let b = 0; b < 4; b++) tone(c, o, 'sine', 60, bar * 4 + b, 0.5, 0.7, 0.002);
        tone(c, o, 'square', midi(prog[bar % 4][0] + 24), bar * 4 + 2, 1.5, 0.03, 0.05);
      }
    },
  },
  {
    title: 'Demo Gruselig', sub: 'horror', tags: ['demo', 'drone', 'dunkel'], secs: 24,
    build: (c, o) => {
      tone(c, o, 'sawtooth', 41.2, 0, 24, 0.12, 3);
      tone(c, o, 'sawtooth', 43.6, 0, 24, 0.1, 5);
      for (let i = 0; i < 6; i++) tone(c, o, 'sine', midi(84 + (i % 3)), i * 4 + 1, 2.5, 0.03, 1);
    },
  },
  {
    title: 'Demo Lustig', sub: 'lustig', tags: ['demo', 'hüpfend', 'comedy'], secs: 24,
    build: (c, o) => {
      const mel = [72, 76, 79, 76, 74, 77, 81, 77];
      for (let i = 0; i < 96; i++) tone(c, o, 'square', midi(mel[i % 8]), i * 0.25, 0.12, 0.05);
      for (let i = 0; i < 48; i++) tone(c, o, 'triangle', midi(i % 2 ? 48 : 55), i * 0.5, 0.2, 0.2);
    },
  },
  {
    title: 'Demo Traurig', sub: 'traurig', tags: ['demo', 'piano', 'emotional'], secs: 32,
    build: (c, o) => {
      const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
      for (let bar = 0; bar < 8; bar++) prog[bar % 4].forEach((n, k) => tone(c, o, 'sine', midi(n), bar * 4 + k * 0.5, 3.5, 0.15, 0.01));
    },
  },
];

const SFX: { title: string; sub: string; secs: number; build: (c: OfflineAudioContext, o: AudioNode) => void }[] = [
  {
    title: 'Whoosh', sub: 'whoosh', secs: 1.2,
    build: (c, o) => {
      const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 1.2);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(300, 0); f.frequency.exponentialRampToValueAtTime(4000, 0.6); f.frequency.exponentialRampToValueAtTime(500, 1.1);
      const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.9, 0.5); g.gain.linearRampToValueAtTime(0, 1.15);
      n.connect(f).connect(g).connect(o); n.start();
    },
  },
  {
    title: 'Impact Hit', sub: 'hit', secs: 1.5,
    build: (c, o) => {
      const osc = c.createOscillator(); osc.frequency.setValueAtTime(120, 0); osc.frequency.exponentialRampToValueAtTime(30, 0.8);
      const g = c.createGain(); g.gain.setValueAtTime(1, 0); g.gain.exponentialRampToValueAtTime(0.001, 1.4);
      osc.connect(g).connect(o); osc.start(); osc.stop(1.5);
      const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.3);
      const ng = c.createGain(); ng.gain.setValueAtTime(0.7, 0); ng.gain.exponentialRampToValueAtTime(0.001, 0.25);
      n.connect(ng).connect(o); n.start();
    },
  },
  {
    title: 'Riser', sub: 'riser', secs: 3,
    build: (c, o) => {
      const osc = c.createOscillator(); osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(100, 0); osc.frequency.exponentialRampToValueAtTime(1200, 2.9);
      const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.35, 2.9); g.gain.linearRampToValueAtTime(0, 3);
      osc.connect(g).connect(o); osc.start(); osc.stop(3);
      const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 3);
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(500, 0); f.frequency.exponentialRampToValueAtTime(8000, 2.9);
      const ng = c.createGain(); ng.gain.setValueAtTime(0, 0); ng.gain.linearRampToValueAtTime(0.4, 2.9); ng.gain.linearRampToValueAtTime(0, 3);
      n.connect(f).connect(ng).connect(o); n.start();
    },
  },
  {
    title: 'UI Klick', sub: 'ui', secs: 0.2,
    build: (c, o) => tone(c, o, 'sine', 1800, 0, 0.08, 0.6, 0.001),
  },
  {
    title: 'UI Pop', sub: 'ui', secs: 0.4,
    build: (c, o) => {
      const osc = c.createOscillator(); osc.frequency.setValueAtTime(400, 0); osc.frequency.exponentialRampToValueAtTime(1200, 0.08);
      const g = c.createGain(); g.gain.setValueAtTime(0.6, 0); g.gain.exponentialRampToValueAtTime(0.001, 0.3);
      osc.connect(g).connect(o); osc.start(); osc.stop(0.4);
    },
  },
  {
    title: 'Meeresrauschen', sub: 'ambience', secs: 20,
    build: (c, o) => {
      const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 20, true);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = c.createGain();
      for (let t = 0; t < 20; t += 5) { g.gain.setValueAtTime(0.2, t); g.gain.linearRampToValueAtTime(0.8, t + 2.5); g.gain.linearRampToValueAtTime(0.2, t + 5); }
      n.connect(f).connect(g).connect(o); n.start();
    },
  },
];

const IMAGES: { title: string; tags: string[]; draw: (g: CanvasRenderingContext2D, w: number, h: number) => void }[] = [
  { title: 'Sonnenuntergang', tags: ['himmel', 'meer', 'warm'], draw: (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1e1b4b'); gr.addColorStop(0.45, '#f43f5e'); gr.addColorStop(0.62, '#fbbf24'); gr.addColorStop(0.63, '#0e7490'); gr.addColorStop(1, '#082f49');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fde68a'; g.beginPath(); g.arc(w / 2, h * 0.6, 160, Math.PI, 0); g.fill();
    } },
  { title: 'Sternennacht', tags: ['nacht', 'sterne', 'dunkel'], draw: (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#020617'); gr.addColorStop(1, '#312e81');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random()})`; g.fillRect(Math.random() * w, Math.random() * h, 2.5, 2.5); }
    } },
  { title: 'Ozean Tiefe', tags: ['meer', 'blau', 'wasser'], draw: (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#22d3ee'); gr.addColorStop(1, '#0c0a3e');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 4; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w / 3, y - 40, (2 * w) / 3, y + 40, w, y); g.stroke(); }
    } },
  { title: 'Neon Gitter', tags: ['retro', 'neon', 'synthwave'], draw: (g, w, h) => {
      g.fillStyle = '#0f0326'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d946ef'; g.lineWidth = 3;
      for (let i = 0; i <= 20; i++) { g.beginPath(); g.moveTo(w / 2, h * 0.5); g.lineTo((i / 20) * w * 3 - w, h); g.stroke(); }
      for (let i = 0; i < 14; i++) { const y = h * 0.5 + Math.pow(i / 14, 2) * h * 0.5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      const s = g.createLinearGradient(0, h * 0.2, 0, h * 0.5); s.addColorStop(0, '#fde047'); s.addColorStop(1, '#ec4899');
      g.fillStyle = s; g.beginPath(); g.arc(w / 2, h * 0.5, 300, Math.PI, 0); g.fill();
    } },
  { title: 'Nebel Wald', tags: ['wald', 'nebel', 'horror'], draw: (g, w, h) => {
      g.fillStyle = '#1f2937'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(10,15,20,${0.3 + Math.random() * 0.5})`; const x = Math.random() * w; g.fillRect(x, 0, 12 + Math.random() * 40, h); }
      const f = g.createLinearGradient(0, h * 0.5, 0, h); f.addColorStop(0, 'rgba(200,210,220,0)'); f.addColorStop(1, 'rgba(200,210,220,0.6)');
      g.fillStyle = f; g.fillRect(0, 0, w, h);
    } },
  { title: 'Pastell Verlauf', tags: ['bunt', 'hell', 'pastell'], draw: (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#fbcfe8'); gr.addColorStop(0.5, '#c7d2fe'); gr.addColorStop(1, '#a7f3d0');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } },
];

async function saveAsset(blob: Blob, a: Omit<Asset, 'search' | 'favorite' | 'createdAt' | 'path'> & { ext: string }, thumb?: Blob) {
  const path = `media/demo/${a.id.replace(/[^a-z0-9-]/gi, '_')}${a.ext}`;
  await writeFile(path, blob);
  let thumbPath: string | undefined;
  if (thumb) { thumbPath = `thumbs/demo/${a.id.replace(/[^a-z0-9-]/gi, '_')}.jpg`; await writeFile(thumbPath, thumb); }
  const { ext, ...rest } = a;
  const full: Asset = { ...rest, path, thumbPath, search: '', favorite: 0, createdAt: Date.now(), size: blob.size };
  full.search = buildSearch(full);
  await db.assets.put(full);
}

export async function installDemoPack(onProgress?: (done: number, total: number) => void) {
  const total = MUSIC.length + SFX.length + IMAGES.length + 2;
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = { source: 'SeaCut Demo (lokal erzeugt)', license: 'CC0', author: 'SeaCut', pack: 'demo' };
  for (const m of MUSIC) {
    const buf = await render(m.secs, m.build);
    await saveAsset(encodeWav(buf), { ...base, id: `demo:music:${m.title}`, kind: 'audio', category: 'music', sub: m.sub, title: m.title, tags: m.tags, duration: buf.duration, peaks: computePeaks(buf), ext: '.wav' });
    tick();
  }
  for (const s of SFX) {
    const buf = await render(s.secs, s.build);
    await saveAsset(encodeWav(buf), { ...base, id: `demo:sfx:${s.title}`, kind: 'audio', category: 'sfx', sub: s.sub, title: s.title, tags: ['demo', s.sub], duration: buf.duration, peaks: computePeaks(buf), ext: '.wav' });
    tick();
  }
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1920;
  const g = cv.getContext('2d')!;
  for (const im of IMAGES) {
    g.clearRect(0, 0, 1080, 1920);
    im.draw(g, 1080, 1920);
    const blob = await canvasToBlob(cv, 'image/jpeg', 0.9);
    const t = await makeImageThumb(blob);
    await saveAsset(blob, { ...base, id: `demo:img:${im.title}`, kind: 'image', category: 'image', title: im.title, tags: ['demo', ...im.tags], width: 1080, height: 1920, ext: '.jpg' }, t.blob);
    tick();
  }
  // Overlays: Lichtleck + Vignette (PNG mit Transparenz)
  const overlays: [string, (g: CanvasRenderingContext2D) => void][] = [
    ['Lichtleck Orange', (g) => {
      const r = g.createRadialGradient(900, 300, 50, 900, 300, 900); r.addColorStop(0, 'rgba(255,170,60,0.9)'); r.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = r; g.fillRect(0, 0, 1080, 1920);
    }],
    ['Vignette Dunkel', (g) => {
      const r = g.createRadialGradient(540, 960, 400, 540, 960, 1150); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,0.85)');
      g.fillStyle = r; g.fillRect(0, 0, 1080, 1920);
    }],
  ];
  for (const [title, draw] of overlays) {
    g.clearRect(0, 0, 1080, 1920);
    draw(g);
    const blob = await canvasToBlob(cv, 'image/png');
    const t = await makeImageThumb(blob);
    await saveAsset(blob, { ...base, id: `demo:ovl:${title}`, kind: 'image', category: 'overlay', title, tags: ['demo', 'overlay'], width: 1080, height: 1920, ext: '.png' }, t.blob);
    tick();
  }
  await db.packs.put({ id: 'demo', name: 'Demo-Paket', importedAt: Date.now(), count: total });
}
