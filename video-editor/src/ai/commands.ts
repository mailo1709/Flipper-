// Anweisungen an die KI auf Deutsch – regelbasiert, läuft ohne Sprachmodell und ohne Internet.
// Beispiel: „Mach das Video 30 Sekunden lang, tausch die Musik und den Anfang dynamischer“
import type { Style } from './director';

export type RangeSpec = { from?: number; to?: number; rel?: 'start' | 'end' | 'middle' | 'current' };
export type ScopeWord = 'video' | 'music' | 'text' | 'voice' | 'sfx';
export type Cmd =
  | { k: 'redo' }
  | { k: 'undo' }
  | { k: 'target'; sec?: number; delta?: number }
  | { k: 'scene'; idx: number | 'current' | 'all'; delta?: number; factor?: number }
  | { k: 'style'; style: Style; range?: RangeSpec }
  | { k: 'music'; op: 'swap' | 'remove' | 'mood' | 'louder' | 'quieter'; mood?: string }
  | { k: 'toggle'; what: 'zooms' | 'transitions' | 'sfx' | 'subtitles' | 'beat'; on: boolean }
  | { k: 'title'; text: string }
  | { k: 'cut'; side: 'start' | 'end'; sec: number }
  | { k: 'trans'; idx: number | 'all'; op: 'softer' | 'harder' | 'remove' }
  | { k: 'textpos'; dy: number; subs: boolean }
  | { k: 'pauses' }
  | { k: 'version' }
  | { k: 'only'; scopes: ScopeWord[] };

const NUMS: Record<string, number> = { ein: 1, eine: 1, einen: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, halbe: 0.5, halb: 0.5, 'eine halbe': 0.5 };
const ORD: Record<string, number> = { erste: 1, ersten: 1, zweite: 2, zweiten: 2, dritte: 3, dritten: 3, vierte: 4, vierten: 4, fünfte: 5, fünften: 5, sechste: 6, sechsten: 6, letzte: -1, letzten: -1 };
export const MOODS: [RegExp, string][] = [
  [/episch|epic|kino|filmisch|gewaltig/, 'episch'], [/chill|entspannt|ruhige musik|lounge|lofi/, 'chill'], [/trau?rig|emotional|melanchol/, 'traurig'],
  [/spannend|spannung|thriller/, 'spannend'], [/horror|gruselig|unheimlich/, 'horror'], [/lustig|fröhlich|witzig|gute laune|happy/, 'lustig'],
  [/elektro|edm|techno|party|beat/, 'elektronisch'],
];

const num = (s: string) => {
  const m = s.match(/^(\d+(?:[.,]\d+)?)$/);
  if (m) return parseFloat(m[1].replace(',', '.'));
  return NUMS[s];
};
const SEC = '(?:s|sek|sekunden?|sec)\\b';
const NUM = '(\\d+(?:[.,]\\d+)?|eine halbe|ein|eine|einen|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwanzig|dreißig|vierzig|fünfzig|sechzig|halbe)';

function rangeOf(s: string): RangeSpec | undefined {
  let m = s.match(new RegExp(`(?:von|ab)\\s+(?:sekunde\\s+)?${NUM}\\s*(?:${SEC})?\\s*(?:bis\\s+(?:sekunde\\s+)?${NUM})?`));
  if (m) return { from: num(m[1]), to: m[2] ? num(m[2]) : undefined };
  m = s.match(new RegExp(`(?:bis|in den ersten)\\s+${NUM}\\s*${SEC}`));
  if (m) return { from: 0, to: num(m[1]) };
  if (/anfang|beginn|intro|start/.test(s)) return { rel: 'start' };
  if (/ende|schluss|outro/.test(s)) return { rel: 'end' };
  if (/mitte/.test(s)) return { rel: 'middle' };
  if (/(?:diese|die|aktuelle|ausgewählte|markierte)n?\s+(?:szene|clip|stelle)/.test(s)) return { rel: 'current' };
}

/** Einen Satz in Befehle übersetzen */
function parseOne(raw: string): Cmd[] {
  const s = ' ' + raw.toLowerCase().replace(/[!?]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const out: Cmd[] = [];
  const neg = /\b(ohne|keine?n?|weg|entfern|lösch|aus\b|ausschalten|deaktivier|nicht)/.test(s);

  if (/rückgängig|undo|mach.*zurück/.test(s)) return [{ k: 'undo' }];
  // Copilot: Anfang/Ende wegschneiden („Kürze die ersten fünf Sekunden“)
  const edge = s.match(new RegExp(`(ersten|letzten)\\s+${NUM}\\s*${SEC}`));
  if (edge && /kürz|schneid|entfern|weg|lösch|raus|streich/.test(s)) { const n = num(edge[2]); if (n) return [{ k: 'cut', side: edge[1] === 'ersten' ? 'start' : 'end', sec: n }]; }
  // Übergänge gezielt („den zweiten Übergang weicher“)
  if (/übergang|übergänge|blende/.test(s) && /weich|sanft|soft|fließend|härt|hart|knackig|schneller|kürzer|zügiger|länger/.test(s) || /übergang\s+(?:nr\.?\s*)?\d|(?:erste|zweite|dritte|vierte|fünfte|sechste|letzte)n?\s+übergang/.test(s)) {
    const o = s.match(/(erste|ersten|zweite|zweiten|dritte|dritten|vierte|vierten|fünfte|fünften|sechste|sechsten|letzte|letzten)\s+(?:übergang|blende)/);
    const n = s.match(/(?:übergang|blende)\s+(?:nr\.?\s*|nummer\s+)?(\d+)/);
    const idx: number | 'all' = n ? parseInt(n[1], 10) : o ? ORD[o[1]] : 'all';
    const op = neg ? 'remove' : /härt|hart|knackig|schneller|kürzer|zügiger/.test(s) ? 'harder' : 'softer';
    if (idx !== 'all' || op !== 'remove') return [{ k: 'trans', idx, op }];
  }
  // Texte/Untertitel verschieben
  if (/untertitel|text|schrift|caption/.test(s) && /oben|unten|höher|tiefer/.test(s)) {
    const amt = /etwas|bisschen|leicht|wenig|minimal/.test(s) ? 0.05 : /deutlich|viel|ganz|weit|stark/.test(s) ? 0.15 : 0.08;
    return [{ k: 'textpos', dy: /oben|höher/.test(s) ? -amt : amt, subs: /untertitel|caption/.test(s) }];
  }
  // Pausen/Stille
  if (/pause|stille|sprechpause/.test(s) && /entfern|kürz|raus|weg|lösch|schneid/.test(s)) return [{ k: 'pauses' }];
  const tm = raw.match(/(?:titel|überschrift)\s*[:=„"]\s*[„"]?([^"“”]+)[“"]?/i);
  if (tm) return [{ k: 'title', text: tm[1].trim() }];

  // Musik
  if (/musik|song|lied|track/.test(s)) {
    if (neg && !/andere|tausch/.test(s)) out.push({ k: 'music', op: 'remove' });
    else if (/leiser/.test(s)) out.push({ k: 'music', op: 'quieter' });
    else if (/lauter/.test(s)) out.push({ k: 'music', op: 'louder' });
    else {
      const mood = MOODS.find(([re]) => re.test(s.replace(/musik|song|lied/g, '')))?.[1];
      if (mood) out.push({ k: 'music', op: 'mood', mood });
      else if (/tausch|ander|wechsel|ersetz|neue|nächste/.test(s)) out.push({ k: 'music', op: 'swap' });
    }
    if (out.length) return out;
  }
  // Ein-/Ausschalter
  const tog = (re: RegExp, what: Extract<Cmd, { k: 'toggle' }>['what']) => { if (re.test(s)) out.push({ k: 'toggle', what, on: !neg }); };
  tog(/untertitel|subtitle|captions/, 'subtitles');
  tog(/zoom|kamerafahrt|ken ?burns/, 'zooms');
  tog(/übergänge|übergang|blende|transition/, 'transitions');
  tog(/soundeffekt|sound-effekt|whoosh|sfx|geräusch/, 'sfx');
  tog(/takt|beat-?sync|im rhythmus/, 'beat');
  if (out.length) return out;

  // Szene verlängern/kürzen
  const longer = /länger|verlänger|mehr zeit/.test(s), shorter = /kürzer|verkürz|kürz/.test(s);
  const sceneWord = /szene|clip|einstellung|shot/.test(s);
  const amount = s.match(new RegExp(`um\\s+${NUM}\\s*(?:${SEC})?`));
  if (sceneWord && (longer || shorter)) {
    let idx: number | 'current' | 'all' = 'current';
    const n = s.match(/(?:szene|clip|einstellung|shot)\s+(?:nr\.?\s*|nummer\s+)?(\d+)/);
    const o = s.match(/(erste|ersten|zweite|zweiten|dritte|dritten|vierte|vierten|fünfte|fünften|sechste|sechsten|letzte|letzten)\s+(?:szene|clip|einstellung)/);
    if (n) idx = parseInt(n[1], 10); else if (o) idx = ORD[o[1]]; else if (/alle/.test(s)) idx = 'all';
    const d = amount ? num(amount[1]) ?? 1 : undefined;
    out.push(d !== undefined ? { k: 'scene', idx, delta: longer ? d : -d } : { k: 'scene', idx, factor: longer ? 1.4 : 0.7 });
    return out;
  }
  // Gesamtlänge
  const total = s.match(new RegExp(`(?:auf|nur|genau|insgesamt|maximal|max\\.?)?\\s*${NUM}\\s*${SEC}\\s*(?:lang|länge|video)?`));
  if (total && /lang|länge|video|auf|kürz|mach/.test(s) && !amount) return [{ k: 'target', sec: num(total[1]) }];
  if ((longer || shorter) && !sceneWord) {
    const d = amount ? num(amount[1]) ?? 5 : undefined;
    return [{ k: 'target', delta: d !== undefined ? (longer ? d : -d) : longer ? 10 : -10 }];
  }
  // Stil
  const range = rangeOf(s);
  if (/dynamisch|schneller|mehr action|actionreich|mehr tempo|spannender|lebendig|energ/.test(s)) return [{ k: 'style', style: 'dynamisch', range }];
  if (/ruhig|langsamer|entspannter|gemütlich|sanfter|weniger hektisch/.test(s)) return [{ k: 'style', style: 'ruhig', range }];
  if (/normal|ausgewogen|mittel/.test(s)) return [{ k: 'style', style: 'ausgewogen', range }];
  if (/nochmal|neu schneiden|andere variante|noch ?mal|neu machen|anders/.test(s)) return [{ k: 'redo' }];
  return out;
}

/** Ganze Anweisung (mehrere Teile mit „und“, Komma, Punkt, „dann“) */
export function parseCommand(text: string): Cmd[] {
  const t = text.replace(/zwischen\s+(\S+)\s+und\s+(\S+)/gi, 'von $1 bis $2');
  const pre: Cmd[] = [];
  let rest = t;
  // „Erstelle eine zweite Version mit …“ → Ergebnis als neues Projekt vorschlagen
  if (/(zweite|neue|weitere|andere|alternative|eigene)n?\s+(version|fassung|variante als kopie)|als (kopie|neue version)/i.test(rest)) { pre.push({ k: 'version' }); rest = rest.replace(/erstell\w*|mach\w*|(eine|einer)?\s*(zweite|neue|weitere|andere|alternative|eigene)n?\s+(version|fassung)|als (kopie|neue version)|\bmit\b/gi, ' '); }
  // „nur die Musik …“ → Änderung auf diese Spuren beschränken
  const only = rest.match(/\bnur\s+(?:auf|in|bei|an)?\s*(?:der|die|den|dem)?\s*(musik|video|bild|text|untertitel|stimme|voiceover|sound|sounds|soundeffekte)(?:-?spur)?/i);
  if (only) {
    const w = only[1].toLowerCase();
    pre.push({ k: 'only', scopes: [/musik/.test(w) ? 'music' : /video|bild/.test(w) ? 'video' : /text|untertitel/.test(w) ? 'text' : /stimme|voice/.test(w) ? 'voice' : 'sfx'] });
  }
  const parts = rest.split(/\.(?!\d)|[;\n]|,(?!\d)|\bund dann\b|\bdann\b|\bund\b|\bsowie\b|\bausserdem\b|\baußerdem\b/i).map((x) => x.trim()).filter(Boolean);
  const out: Cmd[] = [...pre];
  for (const p of parts) out.push(...parseOne(p));
  return out.length === pre.length && pre.every((c) => c.k === 'only') ? [] : out;
}

/** Bereich in Sekunden auflösen */
export function resolveRange(r: RangeSpec | undefined, dur: number): [number, number] {
  if (!r) return [0, dur];
  const part = Math.min(dur / 3, 8);
  if (r.rel === 'start') return [0, part];
  if (r.rel === 'end') return [dur - part, dur];
  if (r.rel === 'middle') return [dur / 2 - part / 2, dur / 2 + part / 2];
  return [Math.max(0, r.from ?? 0), Math.min(dur, r.to ?? dur)];
}

/** Kurze Beschreibung für die Rückmeldung */
export function describe(c: Cmd): string {
  switch (c.k) {
    case 'redo': return 'Neu schneiden (andere Variante)';
    case 'undo': return 'Rückgängig';
    case 'target': return c.sec ? `Videolänge ${c.sec} s` : `Video ${c.delta! > 0 ? 'länger' : 'kürzer'} (${c.delta! > 0 ? '+' : ''}${c.delta} s)`;
    case 'scene': return `${c.idx === 'current' ? 'Aktuelle Szene' : c.idx === 'all' ? 'Alle Szenen' : c.idx === -1 ? 'Letzte Szene' : `Szene ${c.idx}`} ${c.delta !== undefined ? (c.delta > 0 ? `+${c.delta}` : c.delta) + ' s' : c.factor! > 1 ? 'länger' : 'kürzer'}`;
    case 'style': return `${c.style === 'dynamisch' ? 'Dynamischer' : c.style === 'ruhig' ? 'Ruhiger' : 'Ausgewogen'}${c.range ? (c.range.rel === 'current' ? ' (diese Szene)' : c.range.rel === 'start' ? ' (Anfang)' : c.range.rel === 'end' ? ' (Ende)' : c.range.rel === 'middle' ? ' (Mitte)' : ` (${c.range.from ?? 0}–${c.range.to ?? 'Ende'} s)`) : ''}`;
    case 'music': return { swap: 'Andere Musik', remove: 'Musik entfernen', mood: `Musik: ${c.mood}`, louder: 'Musik lauter', quieter: 'Musik leiser' }[c.op];
    case 'toggle': return `${{ zooms: 'Zooms', transitions: 'Übergänge', sfx: 'Soundeffekte', subtitles: 'Untertitel', beat: 'Schnitt im Takt' }[c.what]} ${c.on ? 'an' : 'aus'}`;
    case 'title': return `Titel „${c.text}“`;
    case 'cut': return `${c.side === 'start' ? 'Erste' : 'Letzte'} ${String(c.sec).replace('.', ',')} s entfernt`;
    case 'trans': return `${c.idx === 'all' ? 'Alle Übergänge' : c.idx === -1 ? 'Letzter Übergang' : `Übergang ${c.idx}`} ${{ softer: 'weicher', harder: 'knackiger', remove: 'entfernt' }[c.op]}`;
    case 'textpos': return `${c.subs ? 'Untertitel' : 'Texte'} ${c.dy < 0 ? 'nach oben' : 'nach unten'}`;
    case 'pauses': return 'Lange Pausen entfernt';
    case 'version': return 'Als neue Version vorgeschlagen';
    case 'only': return `Nur Spur: ${c.scopes.join(', ')}`;
  }
}
