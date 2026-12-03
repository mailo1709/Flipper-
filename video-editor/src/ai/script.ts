// Voiceover/Skript → Sätze mit Zeiten → passende Bilder/Clips je Satz (rein, testbar)
import type { Word } from '../subtitles/build';

export interface Segment { text: string; start: number; end: number }
export interface PoolItem { id: string; kind: 'video' | 'image'; duration: number; words: string[]; order: number }
export interface BrollShot { assetId: string; kind: 'video' | 'image'; start: number; dur: number; seg: number; score: number }

export const STOP = new Set('der die das den dem des ein eine einer eines einem einen und oder aber doch noch schon auch nur sehr mal mit ohne von vom zu zum zur im in am an auf aus bei bis für gegen nach über unter vor hinter neben zwischen ist sind war waren wird werden wurde hat haben hatte ich du er sie es wir ihr mich dich uns euch mein dein sein unser euer kein keine nicht so wie als wenn dann da hier dort jetzt heute dieser diese dieses jener man was wer wo wann warum weil dass ob es gibt ganz viel viele mehr alle alles the a an and of to is in on at with for'.split(' '));

/** Grundform grob: Kleinbuchstaben, Umlaute vereinheitlicht, häufige Endungen weg */
export function stem(w: string): string {
  let s = w.toLowerCase().replace(/[^a-zäöüß0-9]/g, '').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
  for (const suf of ['ungen', 'ern', 'en', 'er', 'es', 'em', 'e', 'n', 's']) if (s.length > suf.length + 3 && s.endsWith(suf)) { s = s.slice(0, -suf.length); break; }
  return s;
}

// Verwandte Begriffe (Reise/Kreuzfahrt + Allgemeines), damit „Ozean“ auch „Meer“-Clips findet
const GROUPS = [
  'meer ozean see wasser welle wellen küste atlantik mittelmeer ocean sea water wave',
  'schiff kreuzfahrt boot dampfer deck kabine reling hafen ship cruise boat',
  'strand sand bucht insel palme beach island',
  'sonne sonnenuntergang sonnenaufgang abendrot himmel wolken sunset sunrise sky',
  'stadt altstadt gebäude straße häuser city street',
  'essen restaurant buffet frühstück abendessen dinner food lecker',
  'pool schwimmen baden whirlpool rutsche',
  'nacht abend party show bar cocktail disco night',
  'berg berge natur wald landschaft mountain nature forest',
  'menschen freunde familie leute wir people',
  'drohne luftaufnahme von oben drone aerial',
  'tier tiere delfin delfine wal fische vogel möwe',
];
const SYN = new Map<string, Set<string>>();
for (const g of GROUPS) { const ws = g.split(' ').map(stem); for (const w of ws) SYN.set(w, new Set([...(SYN.get(w) ?? []), ...ws])); }

export function keywords(text: string): string[] {
  return [...new Set(text.split(/[\s,.;:!?„“"()-]+/).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase())).map(stem))];
}

/** Wie gut passt ein Medium zu einem Satz? (0 = gar nicht) */
export function matchScore(kw: string[], item: PoolItem): number {
  if (!kw.length || !item.words.length) return 0;
  const iw = new Set(item.words.flatMap((w) => w.split(/[\s_\-/]+/)).map(stem).filter(Boolean));
  let s = 0;
  for (const k of kw) {
    if (iw.has(k)) { s += 1; continue; }
    const syn = SYN.get(k);
    if (syn && [...syn].some((x) => iw.has(x))) s += 0.6;
  }
  return s / Math.sqrt(kw.length);
}

/** Wörter (aus Whisper) zu Sätzen gruppieren */
export function wordsToSegments(words: Word[], maxDur = 7, gap = 0.8): Segment[] {
  const out: Segment[] = [];
  let cur: Word[] = [];
  const flush = () => { if (cur.length) out.push({ text: cur.map((w) => w.w).join(' ').replace(/\s+([,.!?])/g, '$1').trim(), start: cur[0].s, end: cur[cur.length - 1].e }); cur = []; };
  for (const w of words) {
    const prev = cur[cur.length - 1];
    if (prev && (/[.!?]$/.test(prev.w) || w.s - prev.e > gap || w.e - cur[0].s > maxDur)) flush();
    cur.push(w);
  }
  flush();
  return out;
}

/** Skript in Sätze teilen */
export function splitScript(text: string): string[] {
  return text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+|\n/).map((s) => s.trim()).filter((s) => s.length > 1);
}

/** Skript ohne Aufnahme: Sprechzeit schätzen (ca. 2,6 Wörter pro Sekunde) */
export function scriptTiming(sentences: string[], wps = 2.6, pause = 0.35): Segment[] {
  let t = 0;
  return sentences.map((text) => {
    const n = text.split(/\s+/).filter(Boolean).length;
    const d = Math.max(1.6, n / wps);
    const seg = { text, start: +t.toFixed(3), end: +(t + d).toFixed(3) };
    t += d + pause;
    return seg;
  });
}

/** Skript auf erkannte Sprechpausen verteilen (Voiceover ohne Spracherkennung) */
export function alignScript(sentences: string[], speech: [number, number][]): Segment[] {
  if (!speech.length || !sentences.length) return [];
  const total = speech.reduce((t, [s, e]) => t + e - s, 0);
  const chars = sentences.map((s) => s.length);
  const sum = chars.reduce((a, b) => a + b, 0) || 1;
  // Sprachzeit linear abbilden: Anteil am Text → Zeitpunkt in der Sprache
  const at = (frac: number) => {
    let want = frac * total;
    for (const [s, e] of speech) { if (want <= e - s) return s + want; want -= e - s; }
    return speech[speech.length - 1][1];
  };
  let acc = 0;
  return sentences.map((text, i) => {
    const a = at(acc / sum); acc += chars[i];
    return { text, start: +a.toFixed(3), end: +at(acc / sum).toFixed(3) };
  });
}

/**
 * Pro Satz passende Medien wählen. Lange Sätze bekommen zwei Bilder.
 * Die Bildspur läuft lückenlos von 0 bis zum Ende der Sprache.
 */
export function planBroll(segs: Segment[], pool: PoolItem[], o: { maxShot?: number; tail?: number } = {}): BrollShot[] {
  if (!segs.length || !pool.length) return [];
  const maxShot = o.maxShot ?? 3.8;
  const used = new Map<string, number>();
  const out: BrollShot[] = [];
  let rr = 0; // Reihenfolge für Sätze ohne Treffer
  const end = segs[segs.length - 1].end + (o.tail ?? 0.6);
  segs.forEach((seg, i) => {
    const from = i === 0 ? 0 : seg.start;
    const to = i < segs.length - 1 ? segs[i + 1].start : end;
    const len = to - from;
    if (len <= 0.05) return;
    const n = Math.max(1, Math.ceil(len / maxShot));
    const kw = keywords(seg.text);
    const ranked = pool.map((p) => ({ p, s: matchScore(kw, p) - (used.get(p.id) ?? 0) * 0.45 })).sort((a, b) => b.s - a.s || a.p.order - b.p.order);
    for (let k = 0; k < n; k++) {
      let pick = ranked.find((r) => r.s > 0.25 && !(out.length && out[out.length - 1].assetId === r.p.id));
      if (!pick) {
        // kein inhaltlicher Treffer: das am wenigsten benutzte Medium in Import-Reihenfolge
        const least = [...pool].sort((a, b) => (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0) || ((a.order - rr + pool.length) % pool.length) - ((b.order - rr + pool.length) % pool.length));
        const p = least.find((x) => !(out.length && out[out.length - 1].assetId === x.id)) ?? least[0];
        pick = { p, s: 0 }; rr = (p.order + 1) % pool.length;
      }
      const d = len / n;
      out.push({ assetId: pick.p.id, kind: pick.p.kind, start: +(from + k * d).toFixed(3), dur: +d.toFixed(3), seg: i, score: Math.max(0, pick.s) });
      used.set(pick.p.id, (used.get(pick.p.id) ?? 0) + 1);
      const r = ranked.find((x) => x.p.id === pick!.p.id); if (r) r.s -= 0.45;
      ranked.sort((a, b) => b.s - a.s || a.p.order - b.p.order);
    }
  });
  return out;
}
