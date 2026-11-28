// Lokale Dateien übernehmen (z. B. manuell von pixabay.com/music geladene Songs,
// da Pixabay für Musik/Sounds keine API anbietet).
import { readdirSync, statSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { Store, processCandidate } from './download.mjs';
import { sha1File } from './media.mjs';

const AUDIO = /\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i;
const IMG = /\.(jpe?g|png|webp)$/i;
const VID = /\.(mp4|mov|webm|m4v)$/i;

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

export async function runAddLocal(cfg, outDir, args) {
  if (!args.dir || !args.category) {
    console.log('Benutzung: npm run add-local -- --dir <Ordner> --category music|sfx|image|overlay [--sub episch] [--license "Pixabay Content License"] [--source Pixabay] [--author Name]');
    return;
  }
  const store = new Store(outDir);
  const files = walk(args.dir).filter((f) => AUDIO.test(f) || IMG.test(f) || VID.test(f));
  console.log(`${files.length} Dateien gefunden in ${args.dir}`);
  const kind = args.category === 'image' ? 'image' : args.category === 'overlay' ? 'overlay' : args.category;
  const target = { kind, category: args.category, sub: args.sub || args.mood };
  let ok = 0;
  for (const f of files) {
    const hash = await sha1File(f);
    const c = {
      key: `local:${hash}`, source: args.source || 'Lokal', sourceId: hash.slice(0, 12),
      type: AUDIO.test(f) ? 'audio' : IMG.test(f) ? 'image' : 'video',
      title: basename(f, extname(f)).replace(/[_-]+/g, ' ').trim(), tags: (args.tags || '').split(',').filter(Boolean),
      author: args.author, license: args.license || 'unbekannt – bitte prüfen', licenseUrl: args.licenseUrl, sourceUrl: args.url, ext: extname(f),
    };
    if (store.state.seen[c.key] === 'ok') continue;
    const r = await processCandidate(store, cfg, target, c, f);
    if (r === 'ok') { ok++; console.log(`   ✓ ${c.title}`); }
  }
  store.save(true);
  console.log(`\n${ok} Dateien übernommen. Danach "npm run pack" ausführen.`);
}
