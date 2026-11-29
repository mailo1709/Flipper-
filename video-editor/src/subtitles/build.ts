// Aus Whisper-Wörtern Untertitel-Karten bauen (rein, testbar)
export interface Word { w: string; s: number; e: number }

/** Satz-Zeitstempel → Wörter proportional zur Zeichenlänge verteilen */
export function spreadWords(text: string, s: number, e: number): Word[] {
  const ws = text.trim().split(/\s+/).filter(Boolean);
  const total = ws.reduce((n, w) => n + w.length + 1, 0) || 1;
  let t = s;
  return ws.map((w) => { const d = ((e - s) * (w.length + 1)) / total; const r = { w, s: t, e: t + d }; t += d; return r; });
}

export function chunksToWords(chunks: { text: string; timestamp: [number, number | null] }[], level: string): Word[] {
  const out: Word[] = [];
  for (const c of chunks) {
    const s = c.timestamp[0] ?? 0;
    const e = c.timestamp[1] ?? s + 0.4;
    if (level === 'word') { const w = c.text.trim(); if (w) out.push({ w, s, e }); }
    else out.push(...spreadWords(c.text, s, e));
  }
  return out;
}

export interface Card { start: number; end: number; words: Word[] }

/** Wörter zu kurzen Untertitel-Karten gruppieren (TikTok-Stil: wenige Wörter pro Karte) */
export function groupWords(words: Word[], maxWords = 4, maxDur = 2.4, gap = 0.6): Card[] {
  const cards: Card[] = [];
  let cur: Word[] = [];
  const flush = () => { if (cur.length) { cards.push({ start: cur[0].s, end: Math.max(cur[cur.length - 1].e, cur[0].s + 0.5), words: cur }); cur = []; } };
  for (const w of words) {
    const prev = cur[cur.length - 1];
    if (cur.length && (cur.length >= maxWords || w.e - cur[0].s > maxDur || w.s - prev.e > gap || /[.!?]$/.test(prev.w))) flush();
    cur.push(w);
  }
  flush();
  // Lücken schließen, damit Karten nicht flackern
  for (let i = 0; i < cards.length - 1; i++) if (cards[i + 1].start - cards[i].end < 0.3) cards[i].end = cards[i + 1].start;
  return cards;
}

/** Text bearbeitet → Wort-Zeiten neu zuordnen (gleich viele Wörter: übernehmen, sonst gleichmäßig verteilen) */
export function realignWords(content: string, old: Word[] | undefined, dur: number): Word[] | undefined {
  if (!old?.length) return undefined;
  const ws = content.trim().split(/\s+/).filter(Boolean);
  if (ws.length === old.length) return old.map((o, i) => ({ ...o, w: ws[i] }));
  const s = old[0].s, e = Math.min(dur, old[old.length - 1].e);
  return spreadWords(content, s, e);
}
