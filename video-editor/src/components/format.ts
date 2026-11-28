export function fmtTime(s: number, frames = false): string {
  if (!isFinite(s)) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const base = `${m}:${String(sec).padStart(2, '0')}`;
  return frames ? `${base}.${String(Math.floor((s % 1) * 10))}` : base;
}
