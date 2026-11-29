// Medienverarbeitung mit ffmpeg (ffmpeg-static, falls kein System-ffmpeg)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

const require = createRequire(import.meta.url);
function bin(name) {
  if (process.env[name.toUpperCase() + '_PATH']) return process.env[name.toUpperCase() + '_PATH'];
  try {
    if (name === 'ffmpeg') return require('ffmpeg-static');
    if (name === 'ffprobe') return require('ffprobe-static').path;
  } catch {}
  return name;
}
export const FFMPEG = bin('ffmpeg');
export const FFPROBE = bin('ffprobe');

function run(cmd, args, { capture = false } = {}) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ['ignore', capture ? 'pipe' : 'ignore', 'pipe'] });
    const out = [];
    let err = '';
    if (capture) p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { err += d; if (err.length > 20000) err = err.slice(-10000); });
    p.on('error', rej);
    p.on('close', (code) => (code === 0 ? res(Buffer.concat(out)) : rej(new Error(`${cmd.split(/[\\/]/).pop()} Fehler ${code}: ${err.split('\n').slice(-4).join(' ')}`))));
  });
}

export async function probe(file) {
  const out = await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', file], { capture: true });
  const j = JSON.parse(out.toString());
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  return { duration: Number(j.format?.duration) || 0, width: v?.width, height: v?.height, hasAudio: (j.streams || []).some((s) => s.codec_type === 'audio') };
}

/** Audio: Lautheit normalisieren, auf AAC (m4a) oder MP3 mit fester Bitrate */
export async function processAudio(input, output, { bitrate = 160, format = 'm4a', loudness = -16 } = {}) {
  const codec = format === 'mp3' ? ['-c:a', 'libmp3lame', '-f', 'mp3'] : ['-c:a', 'aac', '-movflags', '+faststart', '-f', 'mp4'];
  await run(FFMPEG, ['-y', '-hide_banner', '-i', input, '-vn', '-map_metadata', '-1', '-af', `loudnorm=I=${loudness}:TP=-1.5:LRA=11`, '-ar', '44100', '-ac', '2', ...codec, '-b:a', `${bitrate}k`, output]);
}

/** Waveform: 400 Spitzenwerte (0..1) */
export async function peaks(file, bins = 400) {
  const raw = await run(FFMPEG, ['-v', 'error', '-i', file, '-ac', '1', '-ar', '4000', '-f', 's16le', '-'], { capture: true });
  const n = Math.floor(raw.length / 2);
  if (!n) return [];
  const per = Math.max(1, Math.floor(n / bins));
  const out = [];
  let max = 1;
  for (let b = 0; b < bins; b++) {
    let m = 0;
    for (let i = b * per; i < Math.min(n, (b + 1) * per); i++) { const v = Math.abs(raw.readInt16LE(i * 2)); if (v > m) m = v; }
    out.push(m);
    if (m > max) max = m;
  }
  return out.map((v) => Math.round((v / max) * 100) / 100);
}

const scaleMax = (max) => `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease`;

/** Bild: max. Kantenlänge, JPEG; plus 320-px-Vorschau */
export async function processImage(input, output, thumb, { max = 1920, png = false } = {}) {
  // PNG behält Transparenz (Sticker), sonst JPEG
  await run(FFMPEG, ['-y', '-hide_banner', '-i', input, '-vf', scaleMax(max), '-frames:v', '1', ...(png ? [] : ['-q:v', '3']), output]);
  await run(FFMPEG, ['-y', '-hide_banner', '-i', output, '-vf', scaleMax(320), '-frames:v', '1', '-q:v', '5', thumb]);
}

/** Video (Overlay): H.264 ohne Ton, max. 1280 px, Safari-kompatibel; plus Vorschau */
export async function processVideo(input, output, thumb, { max = 1280, maxSeconds = 30, keepAudio = false } = {}) {
  const audio = keepAudio ? ['-c:a', 'aac', '-b:a', '128k', '-ac', '2'] : ['-an'];
  await run(FFMPEG, ['-y', '-hide_banner', '-i', input, '-t', String(maxSeconds), ...audio, '-vf', `${scaleMax(max)},scale=trunc(iw/2)*2:trunc(ih/2)*2`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', '-f', 'mp4', output]);
  await run(FFMPEG, ['-y', '-hide_banner', '-ss', '1', '-i', output, '-vf', scaleMax(320), '-frames:v', '1', '-q:v', '5', thumb]).catch(() =>
    run(FFMPEG, ['-y', '-hide_banner', '-i', output, '-vf', scaleMax(320), '-frames:v', '1', '-q:v', '5', thumb]));
}

export function sha1File(file) {
  return new Promise((res, rej) => {
    const h = createHash('sha1');
    createReadStream(file).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
  });
}

/** Tempo (BPM) schätzen – gleicher Algorithmus wie in der App (Energie-Onsets + Autokorrelation) */
export async function bpm(file) {
  const sr = 22050;
  const raw = await run(FFMPEG, ['-v', 'error', '-t', '90', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { capture: true });
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + Math.floor(raw.length / 4) * 4));
  return estimateBpm(x, sr);
}

export function estimateBpm(samples, sampleRate, min = 70, max = 180) {
  const hop = Math.round(sampleRate / 200);
  const frames = Math.floor(samples.length / hop);
  if (frames < 400) return undefined;
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let e = 0; for (let i = 0; i < hop; i++) { const v = samples[f * hop + i]; e += v * v; } env[f] = Math.sqrt(e / hop); }
  const on = new Float32Array(frames);
  for (let f = 1; f < frames; f++) on[f] = Math.max(0, Math.log1p(env[f] * 100) - Math.log1p(env[f - 1] * 100));
  let mean = 0; for (const v of on) mean += v; mean /= frames;
  for (let f = 0; f < frames; f++) on[f] -= mean;
  const rate = sampleRate / hop;
  const score = (lag) => { let s = 0; for (let f = lag; f < frames; f++) s += on[f] * on[f - lag]; return s / (frames - lag); };
  let best = -Infinity, bestLag = 0;
  for (let lag = Math.floor((60 / max) * rate); lag <= Math.ceil((60 / min) * rate); lag++) {
    const s = score(lag) + 0.5 * (2 * lag < frames ? score(2 * lag) : 0);
    if (s > best) { best = s; bestLag = lag; }
  }
  if (!bestLag || best <= 0) return undefined;
  const a = score(bestLag - 1), b = score(bestLag), c = score(bestLag + 1);
  const sh = a - 2 * b + c !== 0 ? (0.5 * (a - c)) / (a - 2 * b + c) : 0;
  return Math.round((60 * rate) / (bestLag + Math.max(-0.5, Math.min(0.5, sh))));
}
