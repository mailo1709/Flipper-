// Smart Asset Finder – rein rechnerischer Teil: Deutsch → Englisch (die Bild-KI versteht Englisch), Ähnlichkeit, Rangliste.
const DE: Record<string, string> = {
  auto: 'car', autos: 'cars', wagen: 'car', bus: 'bus', lkw: 'truck', fahrrad: 'bicycle', motorrad: 'motorcycle', zug: 'train', flugzeug: 'airplane', boot: 'boat', boote: 'boats', schiff: 'ship', schiffe: 'ships', kreuzfahrtschiff: 'cruise ship',
  nacht: 'night', nachts: 'at night', abend: 'evening', abends: 'in the evening', morgen: 'morning', morgens: 'in the morning', tag: 'day', tags: 'during the day', dämmerung: 'dusk',
  regen: 'rain', regnet: 'rain', regnerisch: 'rainy', schnee: 'snow', nebel: 'fog', sonne: 'sun', sonnig: 'sunny', wolken: 'clouds', wolkig: 'cloudy', gewitter: 'thunderstorm', blitz: 'lightning', wind: 'wind', sturm: 'storm',
  sonnenuntergang: 'sunset', sonnenaufgang: 'sunrise', himmel: 'sky', sterne: 'stars', mond: 'moon', regenbogen: 'rainbow',
  meer: 'sea', ozean: 'ocean', wasser: 'water', wellen: 'waves', welle: 'wave', strand: 'beach', sand: 'sand', insel: 'island', hafen: 'harbor', küste: 'coast', see: 'lake', fluss: 'river', wasserfall: 'waterfall', pool: 'swimming pool', palmen: 'palm trees', palme: 'palm tree',
  berg: 'mountain', berge: 'mountains', wald: 'forest', bäume: 'trees', baum: 'tree', wiese: 'meadow', blumen: 'flowers', blume: 'flower', wüste: 'desert', felsen: 'rocks', natur: 'nature', landschaft: 'landscape', garten: 'garden',
  stadt: 'city', straße: 'street', straßen: 'streets', gebäude: 'buildings', haus: 'house', häuser: 'houses', kirche: 'church', brücke: 'bridge', turm: 'tower', altstadt: 'old town', markt: 'market', platz: 'square', laden: 'shop', geschäfte: 'shops', hotel: 'hotel', zimmer: 'room', kabine: 'cabin', deck: 'ship deck', restaurant: 'restaurant', bar: 'bar', bühne: 'stage',
  mensch: 'person', menschen: 'people', person: 'person', personen: 'people', leute: 'people', mann: 'man', männer: 'men', frau: 'woman', frauen: 'women', kind: 'child', kinder: 'children', baby: 'baby', familie: 'family', paar: 'couple', gruppe: 'group', freunde: 'friends', gesicht: 'face', selfie: 'selfie',
  hund: 'dog', hunde: 'dogs', katze: 'cat', katzen: 'cats', vogel: 'bird', vögel: 'birds', möwe: 'seagull', fisch: 'fish', fische: 'fish', delfin: 'dolphin', delfine: 'dolphins', pferd: 'horse', tiere: 'animals', tier: 'animal', schildkröte: 'turtle',
  essen: 'food', teller: 'plate', buffet: 'buffet', kuchen: 'cake', eis: 'ice cream', obst: 'fruit', cocktail: 'cocktail', cocktails: 'cocktails', getränk: 'drink', getränke: 'drinks', kaffee: 'coffee', wein: 'wine', bier: 'beer', pizza: 'pizza',
  tanzen: 'dancing', tanzt: 'dancing', party: 'party', feier: 'celebration', konzert: 'concert', musik: 'music', show: 'show', feuerwerk: 'fireworks', lichter: 'lights', licht: 'light', kerzen: 'candles',
  schwimmen: 'swimming', laufen: 'running', läuft: 'running', rennen: 'running', sport: 'sports', spielen: 'playing', spielt: 'playing', lachen: 'laughing', lacht: 'laughing', essen_: 'eating', springen: 'jumping', surfen: 'surfing', tauchen: 'diving', wandern: 'hiking', fahren: 'driving', fährt: 'driving',
  rot: 'red', rote: 'red', roten: 'red', blau: 'blue', blaue: 'blue', blauen: 'blue', grün: 'green', grüne: 'green', gelb: 'yellow', orange: 'orange', schwarz: 'black', weiß: 'white', bunt: 'colorful', bunte: 'colorful', dunkel: 'dark', dunkle: 'dark', hell: 'bright', golden: 'golden',
  groß: 'big', große: 'big', großen: 'big', klein: 'small', kleine: 'small', alt: 'old', alte: 'old', neu: 'new', schön: 'beautiful', schöne: 'beautiful', nass: 'wet', nasse: 'wet', leer: 'empty', voll: 'crowded',
  luftaufnahme: 'aerial view', drohne: 'aerial drone view', nahaufnahme: 'close-up', unterwasser: 'underwater', innen: 'indoors', draußen: 'outdoors', drinnen: 'indoors',
  mit: 'with', und: 'and', im: 'in the', in: 'in', am: 'at the', an: 'at', auf: 'on', unter: 'under', über: 'over', bei: 'at', vor: 'in front of', ohne: 'without', von: 'of',
};
const DROP = new Set(['finde', 'finden', 'such', 'suche', 'suchen', 'zeig', 'zeige', 'mir', 'alle', 'aufnahmen', 'aufnahme', 'videos', 'video', 'bilder', 'bild', 'fotos', 'foto', 'clips', 'clip', 'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'von', 'mit', 'wo', 'wie', 'bitte']);

/** Suchsatz für die Bild-KI vorbereiten. Unbekannte Wörter bleiben stehen (oft englisch/international). */
export function deToEn(q: string): { en: string; unknown: string[] } {
  const words = q.toLowerCase().replace(/[.,!?;:„“"()]/g, ' ').split(/\s+/).filter(Boolean);
  const out: string[] = [], unknown: string[] = [];
  const content = words.filter((w) => !DROP.has(w) || w === 'mit');
  for (let i = 0; i < content.length; i++) {
    const w = content[i];
    if (w === 'mit' && (i === 0 || i === content.length - 1)) continue;
    const t = DE[w];
    if (t) out.push(t);
    else if (!DROP.has(w)) { out.push(w); if (/[äöüß]/.test(w) || w.length > 3) unknown.push(w); }
  }
  return { en: out.length ? 'a photo of ' + out.join(' ') : '', unknown: unknown.filter((w) => !Object.values(DE).includes(w)) };
}

export function normalize(v: ArrayLike<number>): number[] {
  let n = 0; for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  return Array.from(v, (x) => x / n);
}
export function mean(vs: number[][]): number[] {
  const out = new Array(vs[0].length).fill(0);
  for (const v of vs) for (let i = 0; i < v.length; i++) out[i] += v[i];
  return normalize(out);
}
export const cos = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/** Rangliste: Text→Bild-Werte liegen bei CLIP etwa zwischen 0,15 und 0,35; nur die klar Besten zeigen */
export function rank(q: number[], items: { id: string; v: number[] }[], mode: 'text' | 'image', max = 40, skip?: string): { id: string; score: number }[] {
  const s = items.filter((x) => x.id !== skip).map((x) => ({ id: x.id, score: cos(q, x.v) })).sort((a, b) => b.score - a.score);
  if (!s.length) return [];
  const floor = mode === 'text' ? Math.max(0.18, s[0].score - 0.06) : Math.max(0.72, s[0].score - 0.15);
  return s.filter((x) => x.score >= floor).slice(0, max);
}
