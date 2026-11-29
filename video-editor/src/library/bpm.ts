// Tempo-Schätzung (BPM) aus Mono-Samples: Energie-Hüllkurve → Onsets → Autokorrelation.
// Bewusst einfach und schnell; liefert für Musik mit klarem Beat gute Werte (± 1–2 BPM).
export function estimateBpm(samples: Float32Array, sampleRate: number, opts: { min?: number; max?: number; maxSeconds?: number } = {}): number | undefined {
  const min = opts.min ?? 70, max = opts.max ?? 180;
  const hop = Math.round(sampleRate / 200); // 200 Hz Hüllkurve
  const n = Math.min(samples.length, Math.round((opts.maxSeconds ?? 90) * sampleRate));
  const frames = Math.floor(n / hop);
  if (frames < 400) return undefined;
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const o = f * hop;
    for (let i = 0; i < hop; i++) { const v = samples[o + i]; e += v * v; }
    env[f] = Math.sqrt(e / hop);
  }
  // Onset-Stärke: positive Änderung der (log-)Energie
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, Math.log1p(env[f] * 100) - Math.log1p(env[f - 1] * 100));
  let mean = 0;
  for (let f = 0; f < frames; f++) mean += onset[f];
  mean /= frames;
  for (let f = 0; f < frames; f++) onset[f] -= mean;
  const rate = sampleRate / hop;
  const lagMin = Math.floor((60 / max) * rate), lagMax = Math.ceil((60 / min) * rate);
  let bestLag = 0, best = -Infinity;
  const score = (lag: number) => { let s = 0; for (let f = lag; f < frames; f++) s += onset[f] * onset[f - lag]; return s / (frames - lag); };
  for (let lag = lagMin; lag <= lagMax; lag++) {
    // Halbe/doppelte Periode leicht mitzählen → weniger Oktavfehler
    const s = score(lag) + 0.5 * (2 * lag < frames ? score(2 * lag) : 0);
    if (s > best) { best = s; bestLag = lag; }
  }
  if (!bestLag || best <= 0) return undefined;
  // Parabel-Interpolation für Sub-Frame-Genauigkeit
  const a = score(bestLag - 1), b = score(bestLag), c = score(bestLag + 1);
  const shift = a - 2 * b + c !== 0 ? (0.5 * (a - c)) / (a - 2 * b + c) : 0;
  return Math.round((60 * rate) / (bestLag + Math.max(-0.5, Math.min(0.5, shift))));
}

export function bpmFromBuffer(buf: AudioBuffer): number | undefined {
  const ch = buf.getChannelData(0);
  return estimateBpm(ch, buf.sampleRate);
}
