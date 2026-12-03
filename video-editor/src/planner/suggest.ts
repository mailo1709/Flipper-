// Titel-, Beschreibungs- und Hashtag-Vorschläge aus dem Projektinhalt (offline, regelbasiert, nichts erfunden)
import { STOP } from '../ai/script';
import type { ProjectData, Asset } from '../types';

export interface PostSuggestion { titles: string[]; caption: string; tags: string[] }

const TOPIC_TAGS: Record<string, string[]> = {
  wahr: ['wahregeschichte', 'truestory'], geschichte: ['geschichte', 'history'], ueberleben: ['überleben', 'survival'],
  mystery: ['mystery', 'unerklärlich'], menschen: ['inspiration', 'wahregeschichte'], truecrime: ['truecrime', 'kriminalfall'],
  katastrophe: ['katastrophe', 'rettung'], entdeckung: ['entdeckung', 'wissen'],
};
const EXTRA_STOP = new Set('sich einem einen eines sein seine ihre ihren ihrem nichts etwas wurde wurden hatten konnte konnten immer wieder diese dieser dieses einer jahre jahr niemand plötzlich dann denn doch damit schon langsam dabei'.split(' '));

const sentences = (t: string) => t.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
const tagify = (w: string) => w.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');

/** Häufigste aussagekräftige Wörter (Substantive bevorzugt: großgeschrieben, nicht am Satzanfang) */
export function topWords(text: string, n = 6): string[] {
  const count = new Map<string, { w: string; c: number }>();
  for (const s of sentences(text)) {
    s.split(/[\s,.;:!?„“"()\-–]+/).forEach((w, i) => {
      const k = w.toLowerCase();
      if (w.length < 4 || STOP.has(k) || EXTRA_STOP.has(k) || /^\d+$/.test(w)) return;
      const noun = /^[A-ZÄÖÜ]/.test(w) && i > 0;
      const e = count.get(k) ?? { w, c: 0 };
      e.c += noun ? 2 : 1; count.set(k, e);
    });
  }
  return [...count.values()].sort((a, b) => b.c - a.c).slice(0, n).map((e) => e.w);
}

export function suggestPost(name: string, d: ProjectData, assets: Pick<Asset, 'tags' | 'aiTags'>[] = []): PostSuggestion {
  const story = d.story;
  const texts = d.clips.filter((c) => c.text && !c.autoSub && !c.ai).sort((a, b) => a.start - b.start).map((c) => c.text!.content.trim()).filter(Boolean);
  const subs = d.clips.filter((c) => c.text && c.autoSub).sort((a, b) => a.start - b.start).map((c) => c.text!.content.trim()).join(' ');
  const body = story?.script?.trim() || subs || texts.join('. ');
  const first = sentences(body)[0] ?? '';
  const words = topWords([story?.title ?? '', name, ...texts, body].join('. '));

  const titles: string[] = [];
  const add = (t?: string) => { const x = t?.trim(); if (x && x.length > 2 && !/^(Neues Projekt|Projekt \d+|Unbenannt)/i.test(x) && !titles.some((y) => y.toLowerCase() === x.toLowerCase())) titles.push(cut(x, 70)); };
  add(story?.title); add(texts.find((t) => t.length <= 60)); add(first && cut(first, 70));
  if (words[0] && first) add(`${words[0]}: ${cut(first, 60)}`);
  add(name);

  let caption = sentences(body).slice(0, 2).join(' ');
  caption = cut(caption, 220);
  const srcs = [...new Set((story?.scenes ?? []).map((s) => s.source?.trim()).filter(Boolean).map((u) => u!.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]))];
  if (srcs.length) caption += `\n\nQuellen: ${srcs.join(', ')}`;
  if (story?.scenes?.some((s) => s.illustration)) caption += '\nEinige Bilder sind Illustrationen.';

  const tags: string[] = [];
  const push = (t: string) => { const x = tagify(t); if (x.length > 2 && !tags.includes(x)) tags.push(x); };
  words.slice(0, 4).forEach(push);
  (TOPIC_TAGS[story?.topic ?? ''] ?? []).forEach(push);
  const freq = new Map<string, number>();
  for (const a of assets) for (const t of [...(a.aiTags ?? []), ...a.tags]) freq.set(t, (freq.get(t) ?? 0) + 1);
  [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([t]) => push(t));
  return { titles: titles.slice(0, 4), caption, tags: tags.slice(0, 8) };
}
