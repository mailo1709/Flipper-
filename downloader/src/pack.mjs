// Packt den Katalog in ZIP-Pakete (max. packSizeGB je Paket) + library.json pro Paket
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ZipWriter } from './zip.mjs';
import { readJson, fmtBytes } from './util.mjs';

const NAMES = { video: 'videos', music: 'musik', sfx: 'sounds', image: 'bilder', overlay: 'overlays' };

function csvEscape(s) { s = String(s ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }

export function creditsCsv(items) {
  const rows = [['Datei', 'Titel', 'Kategorie', 'Unterkategorie', 'Urheber', 'Quelle', 'Quell-URL', 'Lizenz', 'Lizenz-URL']];
  for (const i of items) rows.push([i.file, i.title, i.category, i.sub, i.author, i.source, i.sourceUrl, i.license, i.licenseUrl]);
  return '﻿' + rows.map((r) => r.map(csvEscape).join(';')).join('\r\n');
}

export async function runPack(cfg, outDir) {
  const catalog = readJson(join(outDir, 'catalog.json'), { items: [] });
  const mediaDir = join(outDir, 'media');
  const packDir = join(outDir, 'packs');
  mkdirSync(packDir, { recursive: true });
  const limit = Math.floor((cfg.packSizeGB ?? 2) * 1024 ** 3) - 32 * 1024 ** 2; // Puffer für Verzeichnis & library.json
  const items = catalog.items.filter((i) => existsSync(join(mediaDir, i.file)));
  if (!items.length) { console.log('Katalog ist leer – zuerst "npm run download" ausführen.'); return []; }
  writeFileSync(join(outDir, 'CREDITS.csv'), creditsCsv(items));

  const made = [];
  for (const cat of ['video', 'music', 'sfx', 'image', 'overlay']) {
    const list = items.filter((i) => i.category === cat).sort((a, b) => String(a.sub).localeCompare(String(b.sub)) || a.title.localeCompare(b.title));
    if (!list.length) continue;
    // Gierig in Pakete ≤ limit aufteilen
    const groups = [];
    let cur = [], size = 0;
    for (const it of list) {
      if (cur.length && size + it.size > limit) { groups.push(cur); cur = []; size = 0; }
      cur.push(it); size += it.size;
    }
    if (cur.length) groups.push(cur);
    for (let g = 0; g < groups.length; g++) {
      const name = `seacut-${NAMES[cat]}-${g + 1}`;
      const path = join(packDir, name + '.zip');
      const zip = new ZipWriter(path);
      const lib = {
        format: 'seacut-library', version: 1, name: `${NAMES[cat][0].toUpperCase() + NAMES[cat].slice(1)} ${g + 1}/${groups.length}`,
        createdAt: new Date().toISOString(),
        items: groups[g].map(({ size, addedAt, ...rest }) => ({ ...rest, mood: rest.category === 'music' ? rest.sub : undefined })),
      };
      // library.json zuerst → die App kennt die Metadaten sofort
      await zip.addBuffer('library.json', Buffer.from(JSON.stringify(lib)));
      await zip.addBuffer('CREDITS.csv', Buffer.from(creditsCsv(groups[g])));
      let bytes = 0;
      for (const it of groups[g]) {
        await zip.addFile(it.file, join(mediaDir, it.file));
        if (it.thumb && existsSync(join(mediaDir, it.thumb))) await zip.addFile(it.thumb, join(mediaDir, it.thumb));
        bytes += it.size;
      }
      await zip.close();
      console.log(`📦 ${name}.zip  ${groups[g].length} Dateien  ${fmtBytes(bytes)}`);
      made.push(path);
    }
  }
  console.log(`\nFertig: ${made.length} Pakete in ${packDir}`);
  return made;
}
