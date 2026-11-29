// Zerstörungsfreie Ton-Effekte als Web-Audio-Kette (identisch in Vorschau und Export)
import type { AudioFx, Clip } from '../types';
import { EQ_BANDS } from '../types';

export const hasFx = (fx?: AudioFx) => !!fx && (
  !!fx.eq?.some((g) => Math.abs(g) > 0.05) || !!fx.bass || !!fx.treble || (fx.echo?.mix ?? 0) > 0 ||
  (fx.reverb?.mix ?? 0) > 0 || (fx.distortion ?? 0) > 0 || !!fx.pan || !!fx.mono);

const irCache = new Map<string, AudioBuffer>();
/** Künstlicher Nachhall: abklingendes, gefiltertes Rauschen (deterministisch, damit Vorschau = Export) */
function impulse(ctx: BaseAudioContext, size: number): AudioBuffer {
  const sec = 0.4 + size * 3.6;
  const key = `${ctx.sampleRate}|${sec.toFixed(2)}`;
  let b = irCache.get(key);
  if (b) return b;
  const len = Math.floor(ctx.sampleRate * sec);
  b = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      lp += (rnd() - lp) * (0.6 - 0.45 * t); // wird nach hinten dumpfer
      d[i] = lp * Math.pow(1 - t, 2.2);
    }
  }
  irCache.set(key, b);
  return b;
}

/** Sanfte Sättigungskurve; amount 0..1 */
export function distortionCurve(amount: number, n = 2048): Float32Array {
  const k = amount * 60;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    c[i] = k > 0 ? ((1 + k) * x) / (1 + k * Math.abs(x)) : x;
  }
  return c;
}

/** Baut die Effektkette für einen Clip. Liefert Eingang und Ausgang (oder null, wenn keine Effekte). */
export function buildFxChain(ctx: BaseAudioContext, fx?: AudioFx): { input: AudioNode; output: AudioNode; nodes: AudioNode[] } | null {
  if (!hasFx(fx)) return null;
  const f = fx!;
  const nodes: AudioNode[] = [];
  const input = ctx.createGain();
  nodes.push(input);
  let last: AudioNode = input;
  const chain = (n: AudioNode) => { last.connect(n); last = n; nodes.push(n); };

  if (f.mono) {
    // Auf einen Kanal heruntermischen; beim Weiterverbinden wird wieder auf beide Seiten verteilt
    const m = ctx.createGain();
    m.channelCount = 1; m.channelCountMode = 'explicit'; m.channelInterpretation = 'speakers';
    chain(m);
  }
  if ((f.distortion ?? 0) > 0) {
    const ws = ctx.createWaveShaper();
    ws.curve = distortionCurve(f.distortion!) as any;
    ws.oversample = '4x';
    chain(ws);
    const comp = ctx.createGain(); comp.gain.value = 1 / (1 + f.distortion! * 1.5); chain(comp);
  }
  if (f.bass) { const b = ctx.createBiquadFilter(); b.type = 'lowshelf'; b.frequency.value = 120; b.gain.value = f.bass; chain(b); }
  f.eq?.forEach((g, i) => {
    if (Math.abs(g) < 0.05) return;
    const b = ctx.createBiquadFilter();
    b.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
    b.frequency.value = EQ_BANDS[i]; b.Q.value = 1; b.gain.value = g;
    chain(b);
  });
  if (f.treble) { const b = ctx.createBiquadFilter(); b.type = 'highshelf'; b.frequency.value = 6000; b.gain.value = f.treble; chain(b); }

  // Echo und Hall parallel (trocken + nass)
  const wetSum = ctx.createGain();
  nodes.push(wetSum);
  const dry = ctx.createGain(); nodes.push(dry);
  last.connect(dry); dry.connect(wetSum);
  if ((f.echo?.mix ?? 0) > 0) {
    const e = f.echo!;
    const delay = ctx.createDelay(2); delay.delayTime.value = Math.max(0.03, Math.min(1.5, e.time));
    const fb = ctx.createGain(); fb.gain.value = Math.min(0.85, e.feedback);
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5000;
    const wet = ctx.createGain(); wet.gain.value = e.mix;
    last.connect(delay); delay.connect(tone); tone.connect(fb); fb.connect(delay); tone.connect(wet); wet.connect(wetSum);
    nodes.push(delay, fb, tone, wet);
  }
  if ((f.reverb?.mix ?? 0) > 0) {
    const r = f.reverb!;
    const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, r.size);
    const wet = ctx.createGain(); wet.gain.value = r.mix * 0.8;
    last.connect(conv); conv.connect(wet); wet.connect(wetSum);
    nodes.push(conv, wet);
  }
  last = wetSum;
  if (f.pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, f.pan)); chain(p); }
  return { input, output: last, nodes };
}

/** Lautstärke-Faktor aus dem Verlauf (Keyframes) zur lokalen Zeit */
export function volumeKeyAt(c: Pick<Clip, 'volumeKeys'>, local: number): number {
  const k = c.volumeKeys;
  if (!k?.length) return 1;
  const s = [...k].sort((a, b) => a.t - b.t);
  if (local <= s[0].t) return s[0].v;
  for (let i = 1; i < s.length; i++) {
    if (local <= s[i].t) {
      const a = s[i - 1], b = s[i];
      return a.v + ((b.v - a.v) * (local - a.t)) / Math.max(1e-6, b.t - a.t);
    }
  }
  return s[s.length - 1].v;
}

export const FX_PRESETS: { id: string; label: string; fx: AudioFx }[] = [
  { id: 'none', label: 'Aus', fx: {} },
  { id: 'podcast', label: 'Podcast-Stimme', fx: { eq: [-4, 1, 2, 3, 1], bass: 2, treble: 2 } },
  { id: 'telephone', label: 'Telefon', fx: { eq: [-12, -6, 6, 2, -12], mono: true, distortion: 0.15 } },
  { id: 'hall', label: 'Großer Saal', fx: { reverb: { mix: 0.5, size: 0.8 } } },
  { id: 'room', label: 'Kleiner Raum', fx: { reverb: { mix: 0.25, size: 0.2 } } },
  { id: 'cave', label: 'Höhle', fx: { reverb: { mix: 0.6, size: 1 }, echo: { mix: 0.3, time: 0.35, feedback: 0.4 } } },
  { id: 'echo', label: 'Echo', fx: { echo: { mix: 0.45, time: 0.3, feedback: 0.45 } } },
  { id: 'megaphone', label: 'Megafon', fx: { eq: [-12, -4, 8, 4, -12], distortion: 0.45, mono: true } },
  { id: 'bassboost', label: 'Bass-Boost', fx: { bass: 9, eq: [4, 0, 0, 0, 0] } },
  { id: 'underwater', label: 'Unter Wasser', fx: { eq: [3, 2, -10, -12, -12], treble: -12, reverb: { mix: 0.3, size: 0.5 } } },
];
