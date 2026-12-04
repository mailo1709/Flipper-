// KI-Regie per Textanweisung: „Erstelle daraus ein dynamisches 45-Sekunden-TikTok mit spannendem Einstieg und überraschendem Ende“
// Regelbasiert (deutsch, offline) – füllt die Regler der KI-Regie, nichts wird geraten, was nicht im Satz steht.
import type { Style } from './director';
import { MOODS } from './commands';

export interface Brief { style?: Style; target?: number; hook?: boolean; twist?: boolean; music?: string; zooms?: boolean; transitions?: boolean; sfx?: boolean; title?: string; understood: string[] }

const WORDNUM: Record<string, number> = { fünfzehn: 15, zwanzig: 20, dreißig: 30, vierzig: 40, fünfundvierzig: 45, fünfzig: 50, sechzig: 60, neunzig: 90 };

export function parseBrief(text: string): Brief {
  const s = ' ' + text.toLowerCase().replace(/\s+/g, ' ') + ' ';
  const b: Brief = { understood: [] };
  const sec = s.match(/(\d+(?:[.,]\d+)?)\s*-?\s*(?:s\b|sek\b|sekunden|sec\b)/) ?? s.match(/(fünfzehn|zwanzig|dreißig|vierzig|fünfundvierzig|fünfzig|sechzig|neunzig)\s*-?\s*sekunden/);
  const min = s.match(/(\d+(?:[.,]\d+)?|eine?)\s*-?\s*(?:min\b|minuten?)/);
  if (sec) b.target = Math.round(WORDNUM[sec[1]] ?? parseFloat(sec[1].replace(',', '.')));
  else if (min) b.target = Math.round((/^ein/.test(min[1]) ? 1 : parseFloat(min[1].replace(',', '.'))) * 60);
  else if (/tiktok|reel|short/.test(s)) b.target = 30;
  if (b.target) { b.target = Math.max(5, Math.min(180, b.target)); b.understood.push(`Länge ${b.target} s`); }
  if (/dynamisch|schnell|action|energ|tempo|rasant|hektisch|knackig/.test(s)) b.style = 'dynamisch';
  else if (/ruhig|entspannt|langsam|gemütlich|sanft|cineastisch|filmisch|chill/.test(s)) b.style = 'ruhig';
  else if (/ausgewogen|normal/.test(s)) b.style = 'ausgewogen';
  if (b.style) b.understood.push(`Stil ${b.style}`);
  if (/einstieg|anfang|hook|aufhänger|start|intro/.test(s) && /spannend|packend|stark|knall|krass|fesselnd|neugierig|hook|catchy|aufhänger/.test(s)) { b.hook = true; b.understood.push('Spannender Einstieg'); }
  if (/überrasch|plot ?twist|twist|unerwartet|knalleffekt/.test(s) && /ende|schluss|abschluss|twist|finale/.test(s)) { b.twist = true; b.understood.push('Überraschendes Ende'); }
  if (/ohne musik|keine musik/.test(s)) { b.music = 'none'; b.understood.push('Ohne Musik'); }
  else { const m = MOODS.find(([re]) => re.test(s.replace(/chill|ruhig|entspannt/g, b.style === 'ruhig' ? '' : '$&')))?.[1]; if (m && /musik|song|sound|stimmung|vibe/.test(s)) { b.music = m; b.understood.push(`Musik ${m}`); } }
  if (/ohne zoom|keine zoom/.test(s)) { b.zooms = false; b.understood.push('Ohne Zooms'); }
  if (/ohne übergänge|keine übergänge|harte schnitte/.test(s)) { b.transitions = false; b.understood.push('Ohne Übergänge'); }
  if (/ohne (sound)?effekte|keine (sound)?effekte|ohne whoosh/.test(s)) { b.sfx = false; b.understood.push('Ohne Soundeffekte'); }
  const t = text.match(/(?:titel|überschrift)\s*[:=]?\s*[„"“]([^"“”]+)[“"”]/i);
  if (t) { b.title = t[1].trim(); b.understood.push(`Titel „${b.title}“`); }
  return b;
}
