// Offline-Test des Downloaders gegen einen lokalen Mock der drei APIs.
// Prüft: Lizenzfilter, Rate-Limit (429), Duplikate, Fortsetzen, Konvertierung, ZIP-Pakete.
import http from 'node:http';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Unzip, UnzipInflate } from '../../video-editor/node_modules/fflate/esm/index.mjs';
import { FFMPEG } from '../src/media.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(here, 'out');
const files = join(out, 'mock-files');
rmSync(out, { recursive: true, force: true });
mkdirSync(files, { recursive: true });
let failed = false;
const ok = (s) => console.log('  ✓', s);
const fail = (s) => { console.log('  ✗', s); failed = true; };
const ff = (...a) => execFileSync(FFMPEG, ['-loglevel', 'error', '-y', ...a]);

console.log('▶ Testdateien erzeugen');
for (let i = 1; i <= 8; i++) ff('-f', 'lavfi', '-i', `sine=frequency=${200 + i * 70}:duration=${i <= 4 ? 40 : 2}`, join(files, `snd${i}.wav`));
for (let i = 1; i <= 5; i++) ff('-f', 'lavfi', '-i', `color=c=0x${(i * 0x332211).toString(16).padStart(6, '0')}:s=2400x3600:d=1`, '-frames:v', '1', join(files, `img${i}.png`));
ff('-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(files, 'vid1.mp4'));
// B-Roll mit Ton und 2400 px Höhe (soll auf 1920 verkleinert werden, Ton bleibt)
ff('-f', 'lavfi', '-i', 'testsrc=s=1350x2400:d=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', join(files, 'vid2.mp4'));
// Musik mit klarem Beat (120 BPM) für die BPM-Erkennung
ff('-f', 'lavfi', '-i', "aevalsrc='0.8*sin(2*PI*60*t)*exp(-25*mod(t,0.5))':d=40", join(files, 'beat.wav'));

// ── Mock-Server ──
let freesound429 = true;
const reqLog = [];
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  reqLog.push(u.pathname);
  const json = (o, code = 200, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(o)); };
  const B = `http://localhost:${server.address().port}`;
  if (u.pathname.startsWith('/files/')) {
    const f = join(files, u.pathname.slice(7));
    if (!existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200); return res.end(readFileSync(f));
  }
  if (u.pathname === '/pixabay/') {
    if (u.searchParams.get('key') !== 'PKEY') return json({}, 400);
    const page = +u.searchParams.get('page');
    if (page > 1) return json({ totalHits: 3, hits: [] });
    return json({ totalHits: 3, hits: [1, 2, 3].map((i) => ({ id: 100 + i, pageURL: `https://pixabay.com/x-${i}`, tags: 'ocean, sea, blue', user: 'tester', largeImageURL: `${B}/files/img${i}.png`, imageWidth: 2400, imageHeight: 3600 })) });
  }
  if (u.pathname === '/pixabay/videos/') {
    const broll = u.searchParams.get('q') === 'nature';
    if (broll) return json({ totalHits: 1, hits: [{ id: 901, pageURL: 'https://pixabay.com/v2', tags: 'nature, forest', user: 'tester', duration: 3, videos: { large: { url: `${B}/files/vid2.mp4`, width: 1350, height: 2400 }, medium: { url: `${B}/files/vid1.mp4`, width: 1920, height: 1080 } } }] });
    return json({ totalHits: 1, hits: [{ id: 900, pageURL: 'https://pixabay.com/v', tags: 'light leak', user: 'tester', duration: 3, videos: { medium: { url: `${B}/files/vid1.mp4`, width: 1920, height: 1080 } } }] });
  }
  if (u.pathname === '/freesound/search/text/') {
    if (u.searchParams.get('token') !== 'FKEY') return json({ detail: 'auth' }, 401);
    if (freesound429) { freesound429 = false; return json({ detail: 'throttled' }, 429, { 'Retry-After': '1' }); }
    if (!u.searchParams.get('filter').includes('license:"Creative Commons 0"')) return json({ detail: 'no license filter' }, 400);
    const music = u.searchParams.get('filter').includes('[30 TO');
    const page = +u.searchParams.get('page');
    const mk = (id, file, lic = 'http://creativecommons.org/publicdomain/zero/1.0/') => ({ id, name: `Sound ${id}.wav`, tags: ['test'], duration: 5, license: lic, username: 'fs', url: `https://freesound.org/s/${id}`, previews: { 'preview-hq-mp3': `${B}/files/${file}` } });
    if (music) return json({ next: page < 2 ? 'more' : null, results: page === 1 ? [mk(1, 'beat.wav'), mk(2, 'beat.wav' /* Duplikat */), mk(3, 'snd2.wav', 'http://creativecommons.org/licenses/by/4.0/' /* falsche Lizenz */)] : [mk(4, 'snd3.wav')] });
    return json({ next: null, results: [mk(11, 'snd5.wav'), mk(12, 'snd6.wav'), mk(13, 'snd7.wav')] });
  }
  if (u.pathname === '/openverse/audio/') {
    if (u.searchParams.get('license') !== 'cc0') return json({}, 400);
    return json({ page_count: 1, results: [
      { id: 'ov-a1', title: 'Openverse Song', url: `${B}/files/snd4.wav`, filetype: 'wav', creator: 'ov', license: 'cc0', license_url: 'https://creativecommons.org/publicdomain/zero/1.0/', foreign_landing_url: 'https://x', source: 'jamendo', tags: [{ name: 'epic' }], duration: 40000 },
      { id: 'ov-a2', title: 'Nicht CC0', url: `${B}/files/snd8.wav`, license: 'by', duration: 40000 },
    ] });
  }
  if (u.pathname === '/openverse/images/') {
    return json({ page_count: 1, results: [{ id: 'ov-i1', title: 'Openverse Bild', url: `${B}/files/img4.png`, filetype: 'png', creator: 'ov', license: 'cc0', source: 'flickr', tags: [], width: 2400, height: 3600 }] });
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, r));
const B = `http://localhost:${server.address().port}`;

const cfg = {
  outputDir: join(out, 'output'), packSizeGB: 0.0002 /* ≈ 210 KB → mehrere Pakete erzwingen */, audioBitrateKbps: 160, audioFormat: 'm4a', maxImageSize: 1920, concurrency: 2,
  music: { sources: ['freesound', 'openverse'], minDuration: 30, maxDuration: 420, moods: { episch: { count: 3, queries: ['epic'] } } },
  sfx: { sources: ['freesound'], maxDuration: 30, types: { whoosh: { count: 2, queries: ['whoosh'] } } },
  images: { sources: ['pixabay', 'openverse'], count: 4, orientation: 'vertical', queries: ['ocean'] },
  overlays: { sources: ['pixabay'], count: 1, queries: ['light leak'] },
  videos: { sources: ['pixabay'], quality: 'large', maxSeconds: 60, maxSize: 1920, keepAudio: true, subs: { natur: { count: 1, queries: ['nature'] } } },
};
// packSizeGB wird durch 32-MB-Puffer negativ → eigenen Wert setzen
cfg.packSizeGB = (32 * 1024 ** 2 + 300 * 1024) / 1024 ** 3;
writeFileSync(join(out, 'config.test.json'), JSON.stringify(cfg));
const env = { ...process.env, PIXABAY_API_KEY: 'PKEY', FREESOUND_API_KEY: 'FKEY', PIXABAY_API_BASE: `${B}/pixabay/`, FREESOUND_API_BASE: `${B}/freesound/`, OPENVERSE_API_BASE: `${B}/openverse/`, OPENVERSE_CLIENT_ID: '', OPENVERSE_CLIENT_SECRET: '' };
console.log('▶ Download (1. Lauf)');
const { spawn } = await import('node:child_process');
const runAsync = (...a) => new Promise((res) => {
  const p = spawn(process.execPath, [join(root, 'src/index.mjs'), ...a, '--config', join(out, 'config.test.json')], { env });
  let o = '';
  p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d));
  p.on('close', (code) => res({ code, out: o }));
});
let r = await runAsync('download');
if (r.code !== 0) { console.log(r.out); fail('Download-Prozess Exit ' + r.code); }
console.log(r.out.split('\n').filter((l) => /✓|⏳|⚠|GESAMT|\//.test(l)).map((l) => '   | ' + l).join('\n'));
const catalog = JSON.parse(readFileSync(join(cfg.outputDir, 'catalog.json'), 'utf8'));
const cnt = (c, s) => catalog.items.filter((i) => i.category === c && (!s || i.sub === s)).length;
cnt('music', 'episch') === 3 ? ok('Musik episch: 3 (Freesound + Openverse)') : fail('Musik ' + cnt('music', 'episch'));
cnt('sfx', 'whoosh') === 2 ? ok('Sounds whoosh: 2') : fail('SFX ' + cnt('sfx', 'whoosh'));
cnt('image') === 4 ? ok('Bilder: 4 (Pixabay + Openverse)') : fail('Bilder ' + cnt('image'));
cnt('overlay') === 1 ? ok('Overlay-Video: 1') : fail('Overlays ' + cnt('overlay'));
r.out.includes('Rate-Limit') ? ok('HTTP 429 erkannt und abgewartet') : fail('429 nicht behandelt');
const state = JSON.parse(readFileSync(join(cfg.outputDir, 'state.json'), 'utf8'));
state.seen['freesound:2'] === 'dup' ? ok('Duplikat (gleicher Inhalt) übersprungen') : fail('Duplikat: ' + state.seen['freesound:2']);
!catalog.items.some((i) => /Nicht CC0/.test(i.title)) && !state.seen['freesound:3'] && !state.seen['openverse:ov-a2'] ? ok('Nicht-CC0-Treffer herausgefiltert') : fail('Lizenzfilter');
catalog.items.every((i) => i.license && i.source) ? ok('Jeder Eintrag hat Lizenz + Quelle') : fail('Lizenz/Quelle fehlt');

// Konvertierung prüfen
const probe = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]).toString());
const mus = catalog.items.find((i) => i.category === 'music');
const pa = probe(join(cfg.outputDir, 'media', mus.file));
const br = Math.round(pa.format.bit_rate / 1000);
pa.streams[0].codec_name === 'aac' && br >= 120 && br <= 200 ? ok(`Audio → AAC ${br} kbit/s, ${pa.streams[0].sample_rate} Hz`) : fail(`Audio ${pa.streams[0].codec_name} ${br}`);
Array.isArray(mus.peaks) && mus.peaks.length === 400 ? ok('Waveform (400 Werte) vorberechnet') : fail('Peaks');
const img = catalog.items.find((i) => i.category === 'image');
Math.max(img.width, img.height) <= 1920 && img.thumb ? ok(`Bild verkleinert auf ${img.width}×${img.height} + Thumbnail`) : fail(`Bild ${img.width}x${img.height}`);
const ov = catalog.items.find((i) => i.category === 'overlay');
const pv = probe(join(cfg.outputDir, 'media', ov.file));
pv.streams[0].codec_name === 'h264' && pv.streams.length === 1 ? ok(`Overlay-Video → H.264 ${pv.streams[0].width}×${pv.streams[0].height}, ohne Ton`) : fail('Overlay-Video');

const vid = catalog.items.find((i) => i.category === 'video');
if (vid) {
  const pv2 = probe(join(cfg.outputDir, 'media', vid.file));
  const vs2 = pv2.streams.find((x) => x.codec_type === 'video');
  vs2.height <= 1920 && pv2.streams.some((x) => x.codec_type === 'audio') && vid.sub === 'natur' ? ok(`B-Roll-Video → ${vs2.width}×${vs2.height} mit Ton (videos/natur)`) : fail('B-Roll ' + JSON.stringify({ h: vs2.height, a: pv2.streams.length }));
} else fail('kein B-Roll-Video');
const beat = catalog.items.find((i) => i.category === 'music' && i.title === 'Sound 1');
beat?.bpm && Math.abs(beat.bpm - 120) <= 2 ? ok(`BPM erkannt: ${beat.bpm}`) : fail('BPM ' + beat?.bpm);

console.log('▶ Download (2. Lauf → fortsetzen, nichts doppelt)');
const before = reqLog.filter((p) => p.startsWith('/files/')).length;
r = await runAsync('download');
const after = reqLog.filter((p) => p.startsWith('/files/')).length;
const catalog2 = JSON.parse(readFileSync(join(cfg.outputDir, 'catalog.json'), 'utf8'));
catalog2.items.length === catalog.items.length && after === before ? ok('Zweiter Lauf: keine neuen Downloads, Katalog unverändert') : fail(`Resume: ${catalog.items.length}→${catalog2.items.length}, Dateien ${before}→${after}`);

console.log('▶ ZIP-Pakete');
r = await runAsync('pack');
console.log(r.out.split('\n').filter(Boolean).map((l) => '   | ' + l).join('\n'));
const packDir = join(cfg.outputDir, 'packs');
const packs = (await import('node:fs')).readdirSync(packDir).filter((f) => f.endsWith('.zip'));
packs.some((p) => p.startsWith('seacut-videos-')) ? ok('Paket „seacut-videos-…“ für B-Roll') : fail('kein Video-Paket');
packs.length >= 4 ? ok(`${packs.length} Pakete erzeugt`) : fail('Pakete ' + packs);
let allItems = 0;
for (const p of packs) {
  const t = spawnSync('unzip', ['-tq', join(packDir, p)], { encoding: 'utf8' });
  if (t.status !== 0) fail(`unzip -t ${p}: ${t.stdout}${t.stderr}`);
  // Mit fflate streamend lesen – exakt wie die App
  const names = [];
  let libJson = '';
  const uz = new Unzip();
  uz.register(UnzipInflate);
  uz.onfile = (f) => { names.push(f.name); if (f.name === 'library.json') { f.ondata = (e, d) => { libJson += Buffer.from(d).toString(); }; } else f.ondata = () => {}; f.start(); };
  const buf = readFileSync(join(packDir, p));
  for (let o = 0; o < buf.length; o += 65536) uz.push(buf.subarray(o, o + 65536), o + 65536 >= buf.length);
  const lib = JSON.parse(libJson);
  allItems += lib.items.length;
  if (names[0] !== 'library.json') fail(p + ': library.json nicht zuerst');
  for (const it of lib.items) if (!names.includes(it.file) || (it.thumb && !names.includes(it.thumb))) fail(`${p}: ${it.file} fehlt`);
}
allItems === catalog.items.length ? ok(`Alle ${allItems} Einträge in den Paketen, streamend lesbar (fflate), unzip -t OK`) : fail(`Einträge ${allItems}/${catalog.items.length}`);
existsSync(join(cfg.outputDir, 'CREDITS.csv')) ? ok('CREDITS.csv mit Quelle/Lizenz erzeugt') : fail('CREDITS.csv');

console.log('▶ add-local');
mkdirSync(join(out, 'local'), { recursive: true });
ff('-f', 'lavfi', '-i', 'sine=frequency=1234:duration=35', join(out, 'local', 'Mein Song.mp3'));
r = await runAsync('add-local', '--dir', join(out, 'local'), '--category', 'music', '--sub', 'chill', '--license', 'Pixabay Content License', '--source', 'Pixabay');
const catalog3 = JSON.parse(readFileSync(join(cfg.outputDir, 'catalog.json'), 'utf8'));
catalog3.items.some((i) => i.title === 'Mein Song' && i.sub === 'chill' && i.license === 'Pixabay Content License') ? ok('Lokale Datei übernommen (Pixabay-Musik manuell)') : fail('add-local\n' + r.out);

server.close();
console.log(failed ? '\nFEHLGESCHLAGEN' : '\nALLE DOWNLOADER-TESTS OK');
process.exit(failed ? 1 : 0);
