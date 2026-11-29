// Zerlegt Titel/Tags in Such-Wörter (klein, ohne Akzente; ä → a und ae, ß → ss)
const TRANSLIT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
const DIACRITICS = /[̀-ͯ]/g;

const plain = (w: string) => w.normalize('NFKD').replace(DIACRITICS, '').replace(/ß/g, 'ss');

export function tokenize(text: string, max = 40): string[] {
  const out = new Set<string>();
  const lower = String(text || '').normalize('NFC').toLowerCase();
  for (const raw of lower.split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 2) continue;
    out.add(plain(raw));
    if (/[äöüß]/.test(raw)) out.add(raw.replace(/[äöüß]/g, (c) => TRANSLIT[c]));
    if (out.size >= max) break;
  }
  return [...out];
}

/** Suchanfrage → Wörter (Präfix-Suche) */
export function queryTokens(q: string): string[] {
  return plain(String(q || '').toLowerCase()).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);
}
