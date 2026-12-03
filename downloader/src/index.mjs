#!/usr/bin/env node
// easyCut Asset-Downloader – lädt nur CC0-/Pixabay-lizenzierte Medien über offizielle APIs
import { resolve } from 'node:path';
import { loadEnv, loadConfig, ROOT, readJson, fmtBytes } from './util.mjs';
import { runDownload } from './download.mjs';
import { runPack } from './pack.mjs';
import { runAddLocal } from './addLocal.mjs';
import { runModel } from './model.mjs';
import { FFMPEG } from './media.mjs';

loadEnv();
const [cmd = 'help', ...rest] = process.argv.slice(2);
const args = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) { const k = rest[i].slice(2); const v = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : 'true'; args[k] = v; }
}
const cfg = loadConfig(args.config || 'config.json');
const outDir = resolve(ROOT, args.out || cfg.outputDir || './output');

function status() {
  const cat = readJson(resolve(outDir, 'catalog.json'), { items: [] });
  const by = {};
  let total = 0;
  for (const i of cat.items) { const k = i.sub ? `${i.category}/${i.sub}` : i.category; by[k] = by[k] || { n: 0, size: 0 }; by[k].n++; by[k].size += i.size || 0; total += i.size || 0; }
  console.log(`Ausgabe: ${outDir}`);
  for (const [k, v] of Object.entries(by).sort()) console.log(`  ${k.padEnd(22)} ${String(v.n).padStart(5)}  ${fmtBytes(v.size)}`);
  console.log(`  ${'GESAMT'.padEnd(22)} ${String(cat.items.length).padStart(5)}  ${fmtBytes(total)}`);
}

switch (cmd) {
  case 'download':
    console.log(`easyCut Asset-Downloader · ffmpeg: ${FFMPEG}`);
    console.log(`Schlüssel: Pixabay ${process.env.PIXABAY_API_KEY ? '✓' : '✗'} · Freesound ${process.env.FREESOUND_API_KEY ? '✓' : '✗'} · Openverse ${process.env.OPENVERSE_CLIENT_ID ? '✓ (Login)' : '○ (anonym)'}`);
    await runDownload(cfg, outDir, { only: args.only });
    status();
    break;
  case 'pack':
    await runPack(cfg, outDir);
    break;
  case 'status':
    status();
    break;
  case 'model':
    await runModel(outDir, rest.find((a) => !a.startsWith('-')) || 'whisper');
    break;
  case 'add-local':
    await runAddLocal(cfg, outDir, args);
    break;
  default:
    console.log(`Befehle:
  npm run download              Medien laden (fortsetzbar, Strg+C zum Pausieren)
  npm run download -- --only music/episch,sfx   nur bestimmte Kategorien
  npm run pack                  ZIP-Pakete (≤ ${cfg.packSizeGB} GB) bauen → ${outDir}/packs
  npm run status                Übersicht
  npm run model                 Untertitel-Modell (Whisper, ~45 MB) als ZIP für den Offline-Import
  npm run model -- stimme       Vorlesestimme (Thorsten, ~63 MB; auch: kerstin, ramona, eva)
  npm run model -- bildki       Bild-KI (CLIP, ~152 MB)
  npm run model -- alle         alle KI-Modelle
  npm run add-local -- --dir <Ordner> --category music --sub episch --license "Pixabay Content License" --source Pixabay`);
}
