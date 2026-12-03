// Posting-Planer – reine Logik (ohne Browser), damit sie leicht zu testen ist

export type Platform = 'tiktok' | 'instagram' | 'youtube' | 'facebook';
export interface PlannedPost {
  id: string;
  /** Geplanter Zeitpunkt (ms seit 1970) */
  at: number;
  platforms: Platform[];
  /** Beschreibung / Bildunterschrift */
  caption: string;
  /** Hashtags ohne „#“, klein geschrieben wie eingegeben */
  tags: string[];
  /** Titel (für YouTube) */
  title?: string;
  /** Video-Datei im App-Speicher (OPFS-Pfad) */
  videoPath?: string;
  videoName?: string;
  projectId?: string;
  status: 'planned' | 'posted';
  postedAt?: number;
  createdAt: number;
}

export const PLATFORMS: Record<Platform, { label: string; captionMax: number; tagsMax: number; titleMax?: number; tip: string }> = {
  tiktok: { label: 'TikTok', captionMax: 2200, tagsMax: 10, tip: 'Gute Zeiten: abends 18–21 Uhr' },
  instagram: { label: 'Instagram', captionMax: 2200, tagsMax: 30, tip: 'Gute Zeiten: mittags und abends' },
  youtube: { label: 'YouTube Shorts', captionMax: 5000, tagsMax: 15, titleMax: 100, tip: 'Titel kurz und neugierig machen' },
  facebook: { label: 'Facebook', captionMax: 5000, tagsMax: 10, tip: 'Wenige Hashtags reichen' },
};

/** Hashtag-Vorschläge zum Antippen */
export const TAG_SUGGESTIONS: { label: string; tags: string[] }[] = [
  { label: 'Kreuzfahrt', tags: ['kreuzfahrt', 'cruise', 'cruiselife', 'schiff', 'urlaub', 'meer', 'reisen', 'travel'] },
  { label: 'Reichweite', tags: ['fyp', 'foryou', 'viral', 'trending', 'fürdich'] },
  { label: 'Natur', tags: ['sonnenuntergang', 'sunset', 'ozean', 'strand', 'beach'] },
  { label: 'Essen', tags: ['food', 'foodie', 'buffet', 'lecker'] },
];

/** Hashtags aus Freitext: „#Urlaub, meer  #Meer“ → ['urlaub', 'meer'] (ohne Doppelte, Groß/klein egal) */
export function parseTags(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/[\s,;]+/)) {
    const t = raw.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
    if (!t) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/** Fertiger Text zum Einfügen in die App: Beschreibung + Hashtags (begrenzt je Plattform) */
export function buildPostText(p: Pick<PlannedPost, 'caption' | 'tags'>, platform?: Platform): string {
  const max = platform ? PLATFORMS[platform].tagsMax : 30;
  const tags = p.tags.slice(0, max).map((t) => '#' + t).join(' ');
  return [p.caption.trim(), tags].filter(Boolean).join('\n\n');
}

/** Warnungen: zu lang, zu viele Hashtags, Zeit in der Vergangenheit */
export function checkPost(p: Pick<PlannedPost, 'caption' | 'tags' | 'platforms' | 'at' | 'title'>, now = Date.now()): string[] {
  const w: string[] = [];
  if (!p.platforms.length) w.push('Wähle mindestens eine Plattform');
  for (const id of p.platforms) {
    const pl = PLATFORMS[id];
    const len = buildPostText(p, id).length;
    if (len > pl.captionMax) w.push(`${pl.label}: Text ist ${len - pl.captionMax} Zeichen zu lang`);
    if (p.tags.length > pl.tagsMax) w.push(`${pl.label}: nur die ersten ${pl.tagsMax} Hashtags werden genutzt`);
    if (pl.titleMax && (p.title?.length ?? 0) > pl.titleMax) w.push(`${pl.label}: Titel ist zu lang (max. ${pl.titleMax})`);
  }
  if (p.at < now - 60_000) w.push('Der Zeitpunkt liegt in der Vergangenheit');
  return w;
}

/** Beiträge, die jetzt dran sind (fällig, noch nicht gepostet, noch nicht gemeldet) */
export function duePosts(list: PlannedPost[], now: number, notified: Set<string>): PlannedPost[] {
  return list.filter((p) => p.status === 'planned' && p.at <= now && !notified.has(p.id));
}

/** Nach Tagen gruppieren (Reihenfolge: früheste zuerst) */
export function groupByDay(list: PlannedPost[], now = Date.now()): { key: string; label: string; posts: PlannedPost[] }[] {
  const day = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const today = day(now);
  const groups = new Map<number, PlannedPost[]>();
  for (const p of [...list].sort((a, b) => a.at - b.at)) {
    const k = day(p.at);
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return [...groups.entries()].map(([k, posts]) => {
    const diff = Math.round((k - today) / 86_400_000);
    const label = diff === 0 ? 'Heute' : diff === 1 ? 'Morgen' : diff === -1 ? 'Gestern'
      : new Date(k).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
    return { key: String(k), label, posts };
  });
}

const icsDate = (t: number) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (m) => '\\' + m);

/** Kalender-Eintrag (.ics) mit Erinnerung – das iPhone/iPad erinnert dann auch, wenn easyCut geschlossen ist */
export function icsFor(p: PlannedPost, remindMinutes = 10): string {
  const names = p.platforms.map((x) => PLATFORMS[x].label).join(', ');
  const summary = `Posten: ${p.title || p.videoName || 'Video'} (${names})`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//easyCut//Planer//DE', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${p.id}@seacut`,
    `DTSTAMP:${icsDate(p.createdAt)}`,
    `DTSTART:${icsDate(p.at)}`,
    `DTEND:${icsDate(p.at + 15 * 60_000)}`,
    `SUMMARY:${icsText(summary)}`,
    `DESCRIPTION:${icsText('Öffne easyCut → Planer → „Jetzt posten“.\n\n' + buildPostText(p))}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(summary)}`, `TRIGGER:-PT${Math.max(0, Math.round(remindMinutes))}M`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

/** Wert für <input type="datetime-local"> (lokale Zeit) und zurück */
export function toLocalInput(t: number): string {
  const d = new Date(t);
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}
export function fromLocalInput(s: string): number { const t = new Date(s).getTime(); return Number.isFinite(t) ? t : Date.now(); }

/** Vorschlag für den nächsten guten Zeitpunkt: heute oder morgen um 19:00 */
export function suggestTime(now = Date.now()): number {
  const d = new Date(now); d.setHours(19, 0, 0, 0);
  if (d.getTime() < now + 30 * 60_000) d.setDate(d.getDate() + 1);
  return d.getTime();
}
