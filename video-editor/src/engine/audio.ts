// Audio-Mischung für Vorschau (AudioContext) und Export (OfflineAudioContext).
// Lautstärke, Fades und Musik-Ducking werden als Gain-Kurve berechnet –
// dadurch klingt die Vorschau exakt wie der Export.
import type { Clip, ProjectData } from '../types';
import { getAsset } from './assets';
import { decodeAudio } from './audioContext';
import { readFile } from '../storage/files';
import { sourceTime, rateAt } from './motion';
import { buildFxChain, volumeKeyAt } from './audioFx';
import { clipTrackState } from '../timeline/tracks';

const reversed = new WeakMap<AudioBuffer, AudioBuffer>();
/** Umgedrehte Kopie eines Puffers (gecacht) */
function reverseBuffer(ctx: BaseAudioContext, b: AudioBuffer): AudioBuffer {
  let r = reversed.get(b);
  if (!r) {
    r = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
    for (let ch = 0; ch < b.numberOfChannels; ch++) { const src = b.getChannelData(ch), dst = r.getChannelData(ch); for (let i = 0, n = src.length; i < n; i++) dst[i] = src[n - 1 - i]; }
    reversed.set(b, r);
  }
  return r;
}

export function isAudible(c: Clip): boolean {
  if (c.track === 'voice' || c.track === 'music' || c.track === 'sfx') return true;
  if (c.track === 'video' || c.track === 'overlay') return getAsset(c.assetId)?.kind === 'video' && c.volume > 0 && !c.freeze;
  return false;
}

export async function loadBuffers(d: ProjectData): Promise<Map<string, AudioBuffer>> {
  const out = new Map<string, AudioBuffer>();
  const ids = [...new Set(d.clips.filter(isAudible).map((c) => c.assetId!).filter(Boolean))];
  await Promise.all(
    ids.map(async (id) => {
      const a = getAsset(id);
      if (!a) return;
      if (a.kind === 'video' && (a.size ?? 0) > 600 * 1024 * 1024) return; // sehr große Videos: Ton überspringen
      const buf = await decodeAudio(a.path, () => readFile(a.path));
      if (buf) out.set(id, buf);
    }),
  );
  return out;
}

/** Voiceover-Bereiche (zusammengeführt) für Ducking */
export function voiceRanges(d: ProjectData): [number, number][] {
  const r = d.clips.filter((c) => c.track === 'voice' && c.volume > 0 && !clipTrackState(d, c).muted).map((c) => [c.start, c.start + c.duration] as [number, number]);
  r.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const x of r) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1] + 0.3) last[1] = Math.max(last[1], x[1]);
    else out.push([...x]);
  }
  return out;
}

export function duckGain(d: ProjectData, ranges: [number, number][], t: number): number {
  if (!d.ducking.enabled) return 1;
  const { level, attack, release } = d.ducking;
  let g = 1;
  for (const [s, e] of ranges) {
    let k = 0;
    if (t >= s && t <= e) k = 1;
    else if (t < s && t > s - attack) k = 1 - (s - t) / attack;
    else if (t > e && t < e + release) k = 1 - (t - e) / release;
    if (k > 0) g = Math.min(g, 1 - (1 - level) * k);
  }
  return g;
}

export function clipGainAt(c: Clip, t: number): number {
  const local = t - c.start;
  let g = c.volume * volumeKeyAt(c, local);
  if (c.fadeIn > 0 && local < c.fadeIn) g *= Math.max(0, local / c.fadeIn);
  const rem = c.duration - local;
  if (c.fadeOut > 0 && rem < c.fadeOut) g *= Math.max(0, rem / c.fadeOut);
  return g;
}

export interface AudioGraph { stop(): void }

/**
 * Plant alle Audio-Clips ab Timeline-Zeit `from` ein. `when` = Kontextzeit, zu der `from` erklingt.
 */
export function scheduleAudio(
  ctx: BaseAudioContext,
  d: ProjectData,
  buffers: Map<string, AudioBuffer>,
  from: number,
  when: number,
  dest: AudioNode,
  opts: { skipTrack?: Clip['track'] } = {},
): AudioGraph {
  const master = ctx.createGain();
  master.gain.value = d.masterVolume;
  // Sanfter Limiter gegen Übersteuerung
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -3;
  comp.knee.value = 6;
  comp.ratio.value = 12;
  comp.attack.value = 0.003;
  comp.release.value = 0.15;
  master.connect(comp).connect(dest);
  const ranges = voiceRanges(d);
  const sources: AudioBufferSourceNode[] = [];
  const fxNodes: AudioNode[] = [];
  const RATE = 30; // Kurvenpunkte pro Sekunde

  for (const c of d.clips) {
    if (!isAudible(c) || c.track === opts.skipTrack || clipTrackState(d, c).muted) continue;
    const buf = c.assetId ? buffers.get(c.assetId) : undefined;
    if (!buf) continue;
    const end = c.start + c.duration;
    if (end <= from) continue;
    const tlStart = Math.max(from, c.start);
    const offsetInClip = tlStart - c.start;
    const hasCurve = !!c.speedCurve && c.speedCurve !== 'none';
    const srcAt = sourceTime(c, tlStart);
    if (srcAt >= buf.duration) continue;
    // Rückwärts: im umgedrehten Puffer vorwärts spielen
    const useBuf = c.reverse ? reverseBuffer(ctx, buf) : buf;
    const srcOffset = c.reverse ? Math.max(0, buf.duration - srcAt) : srcAt;
    const startAt = when + (tlStart - from);
    const tlDur = Math.min(c.duration - offsetInClip, hasCurve ? Infinity : (buf.duration - srcOffset) / c.speed);
    const playDur = tlDur * c.speed;
    if (tlDur <= 0.01) continue;

    const src = ctx.createBufferSource();
    src.buffer = useBuf;
    src.playbackRate.value = c.speed;
    if (hasCurve) {
      // Tempokurve: Abspielrate über die Zeit automatisieren
      const n = Math.max(2, Math.ceil(tlDur * 20));
      const rates = new Float32Array(n);
      for (let i = 0; i < n; i++) rates[i] = rateAt(c, (offsetInClip + (i / (n - 1)) * tlDur) / c.duration);
      src.playbackRate.setValueAtTime(rates[0], startAt);
      try { src.playbackRate.setValueCurveAtTime(rates, startAt, tlDur); } catch { /* konstant */ }
    }
    const g = ctx.createGain();
    const n = Math.max(2, Math.ceil(tlDur * RATE) + 1);
    const curve = new Float32Array(n);
    const duck = c.track === 'music';
    for (let i = 0; i < n; i++) {
      const t = tlStart + (i / (n - 1)) * tlDur;
      curve[i] = clipGainAt(c, t) * (duck ? duckGain(d, ranges, t) : 1);
    }
    g.gain.setValueAtTime(curve[0], startAt);
    try {
      g.gain.setValueCurveAtTime(curve, startAt, tlDur);
    } catch {
      g.gain.value = curve[0];
    }
    const fxc = buildFxChain(ctx, c.audioFx);
    if (fxc) { src.connect(fxc.input); fxc.output.connect(g); fxNodes.push(...fxc.nodes); }
    else src.connect(g);
    g.connect(master);
    if (hasCurve) { src.start(startAt, srcOffset); src.stop(startAt + tlDur); }
    else src.start(startAt, srcOffset, playDur);
    sources.push(src);
  }
  return {
    stop() {
      for (const s of sources) { try { s.stop(); } catch {} try { s.disconnect(); } catch {} }
      for (const n of fxNodes) { try { n.disconnect(); } catch {} }
      try { master.disconnect(); comp.disconnect(); } catch {}
    },
  };
}

/** Komplette Tonspur offline rendern (für Export) */
export async function renderMix(d: ProjectData, duration: number, sampleRate = 48000, from = 0): Promise<AudioBuffer> {
  const buffers = await loadBuffers(d);
  const len = Math.max(1, Math.ceil(duration * sampleRate));
  const OAC = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  const ctx: OfflineAudioContext = new OAC(2, len, sampleRate);
  scheduleAudio(ctx, d, buffers, from, 0, ctx.destination);
  const out = await ctx.startRendering();
  // Spitzen-Normalisierung: verhindert Übersteuern im fertigen Video
  let peak = 0;
  for (let ch = 0; ch < out.numberOfChannels; ch++) {
    const x = out.getChannelData(ch);
    for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; }
  }
  if (peak > 0.944) {
    const g = 0.944 / peak; // −0,5 dBFS
    for (let ch = 0; ch < out.numberOfChannels; ch++) { const x = out.getChannelData(ch); for (let i = 0; i < x.length; i++) x[i] *= g; }
  }
  return out;
}
