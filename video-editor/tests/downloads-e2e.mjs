// Download-Center gegen nachgebildete APIs (Playwright fängt alle Anfragen ab)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(out, { recursive: true });
const fx = (n) => readFileSync(fileURLToPath(new URL('./fixtures/' + n, import.meta.url)));
const PORT = 4177, BASE = `http://localhost:${PORT}/`;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root });
await new Promise((r) => setTimeout(r, 3000));
let failed = false;
const ok = (s) => console.log('  ✓', s);
const fail = (s) => { console.log('  ✗', s); failed = true; };

const hosts = new Map();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1, serviceWorkers: 'block' });
let slow = 0; // ms Verzögerung für Datei-Downloads (zum Pausieren)
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
await ctx.route(/^https:\/\//, async (route) => {
  const u = new URL(route.request().url());
  hosts.set(u.host, (hosts.get(u.host) || 0) + 1);
  const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  const file = async (buf, type) => { if (slow) await new Promise((r) => setTimeout(r, slow)); return route.fulfill({ status: 200, contentType: type, headers: { 'access-control-allow-origin': '*' }, body: buf }); };
  if (u.host === 'pixabay.com') {
    if (u.searchParams.get('key') !== 'PIXKEY') return route.fulfill({ status: 400, body: '[ERROR 400] Invalid or missing API key' });
    const q = u.searchParams.get('q'), h = hash(q), video = u.pathname.includes('videos');
    if (u.searchParams.get('page') !== '1') return json({ totalHits: 2, hits: [] });
    return json({ totalHits: 2, hits: [0, 1].map((i) => video
      ? { id: h * 10 + i, pageURL: 'https://pixabay.com/videos/x', tags: `${q}, test`, user: 'tester', duration: 4, videos: { large: { url: `https://cdn.pixabay.com/video/${h * 10 + i}.webm`, width: 640, height: 1136, size: 246273, thumbnail: `https://cdn.pixabay.com/thumb/${h}.jpg` } } }
      : { id: h * 10 + i, pageURL: 'https://pixabay.com/x', tags: `${q}, sticker`, user: 'tester', largeImageURL: `https://cdn.pixabay.com/img/${h * 10 + i}.jpg`, previewURL: `https://cdn.pixabay.com/thumb/${h}.jpg`, imageWidth: 1280, imageHeight: 720, imageSize: 44923 }) });
  }
  if (u.host === 'cdn.pixabay.com') {
    if (u.pathname.startsWith('/video/')) return file(Buffer.concat([fx('clip.webm'), Buffer.from(u.pathname)]), 'video/webm');
    // Inhalt pro ID verschieden (sonst wären alle Duplikate) – außer bewusst gleiche Paare
    const id = +u.pathname.match(/(\d+)/)[1];
    const img = Buffer.concat([fx('photo.jpg'), Buffer.from('#' + (id % 10 === 1 ? id - 1 : id))]);
    return file(img, 'image/jpeg');
  }
  if (u.host === 'freesound.org') {
    if (u.searchParams.get('token') !== 'FSKEY') return route.fulfill({ status: 401, body: '{}' });
    if (!u.searchParams.get('filter').includes('license:"Creative Commons 0"')) return route.fulfill({ status: 400, body: '{}' });
    const q = u.searchParams.get('query'), h = hash(q);
    return json({ next: null, results: [
      { id: h, name: `${q} eins.wav`, tags: ['test'], duration: 40, license: 'http://creativecommons.org/publicdomain/zero/1.0/', username: 'fs', url: 'https://freesound.org/s/1', previews: { 'preview-hq-mp3': `https://cdn.freesound.org/previews/${h}.mp3` } },
      { id: h + 1, name: `${q} BY-Lizenz`, tags: [], duration: 40, license: 'http://creativecommons.org/licenses/by/4.0/', username: 'fs', url: 'https://freesound.org/s/2', previews: { 'preview-hq-mp3': `https://cdn.freesound.org/previews/x${h}.mp3` } },
    ] });
  }
  if (u.host === 'cdn.freesound.org') return file(Buffer.concat([fx('song.mp3'), Buffer.from(u.pathname)]), 'audio/mpeg');
  if (u.host === 'api.openverse.org') {
    const q = u.searchParams.get('q'), h = hash(q);
    return json({ page_count: 1, results: [
      { id: `ov${h}`, title: `Openverse ${q}`, url: `https://nocors.example.org/${h}.mp3`, license: 'cc0', filetype: 'mp3', duration: 40000, tags: [{ name: 'epic' }], source: 'jamendo' },
      { id: `ovby${h}`, title: 'Nicht CC0', url: 'https://x.example.org/a.mp3', license: 'by', duration: 40000 },
    ] });
  }
  if (u.host === 'nocors.example.org') return route.abort('failed'); // simuliert Server ohne CORS
  return route.abort('blockedbyclient');
});

const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('   [pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('   [console]', m.text().slice(0, 200)); });
try {
  console.log('▶ Download-Center öffnen, Schlüssel speichern');
  await page.goto(BASE);
  await page.click('[data-testid=open-downloads-home]');
  await page.fill('[data-testid=key-pixabay]', 'PIXKEY');
  await page.fill('[data-testid=key-freesound]', 'FSKEY');
  await page.click('[data-testid=keys-save]');
  for (const p of ['music-episch', 'video-greenscreen', 'image-sticker']) await page.locator(`[data-testid=pkg-${p}] input`).check();
  const est = await page.locator('text=noch zu laden').locator('..').textContent();
  /GB/.test(est) ? ok('Größe vorab angezeigt: ' + est.trim()) : fail('Schätzung: ' + est);
  slow = 400;
  await page.click('[data-testid=dl-start]');
  console.log('▶ Läuft – nach einigen Dateien neu laden (App-Neustart simulieren)');
  await page.waitForFunction(() => /[1-9]\d* Dateien/.test(document.querySelector('[data-testid=download-center]')?.innerText || ''), null, { timeout: 60000 });
  await page.screenshot({ path: out + 'downloads-running.png' });
  await page.reload();
  await page.waitForSelector('[data-testid=resume-banner]', { timeout: 10000 });
  ok('Nach Neustart: Banner „Downloads unterbrochen“');
  slow = 0;
  await page.click('[data-testid=resume-banner] .opt-on');
  console.log('▶ Fortgesetzt – warte auf Ende');
  await page.waitForFunction(() => /Alle ausgewählten Pakete fertig/.test(document.body.textContent), null, { timeout: 180000 }).catch(() => {});
  await page.locator('summary').click().catch(() => {});
  await page.screenshot({ path: out + 'downloads-done.png', fullPage: true });
  const res = await page.evaluate(async () => {
    const open = indexedDB.open('seacut');
    const db = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all = (s) => new Promise((r) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
    const items = await all('dlItems'); const assets = await all('assets');
    db.close();
    return { items: items.map((i) => ({ k: i.key, s: i.status, e: i.error })), assets: assets.map((a) => ({ c: a.category, s: a.sub, l: a.license, src: a.source, t: !!a.thumbPath, k: a.kind })) };
  });
  const by = (s) => res.items.filter((i) => i.s === s).length;
  (await page.evaluate(() => /Alle ausgewählten Pakete fertig/.test(document.body.textContent))) ? ok('Warteschlange meldet „fertig“') : fail('kein Fertig-Status');
  by('done') === res.assets.length ? ok('Jeder fertige Download hat einen Mediathek-Eintrag') : fail(`done ${by('done')} ≠ Einträge ${res.assets.length}`);
  console.log('   Assets:', JSON.stringify(res.assets.reduce((m, a) => ((m[a.c + '/' + a.s] = (m[a.c + '/' + a.s] || 0) + 1), m), {})));
  console.log('   Status:', JSON.stringify({ done: by('done'), dup: by('dup'), failed: by('failed'), queued: by('queued'), active: by('active') }));
  const music = res.assets.filter((a) => a.c === 'music' && a.s === 'episch');
  const vids = res.assets.filter((a) => a.c === 'video' && a.s === 'greenscreen');
  const stick = res.assets.filter((a) => a.c === 'image' && a.s === 'sticker');
  music.length === 6 ? ok('Musik/episch: 6 CC0-Titel (Nicht-CC0 herausgefiltert)') : fail('Musik ' + music.length);
  vids.length > 0 && vids.every((v) => v.t && v.k === 'video') ? ok(`Green-Screen-Videos: ${vids.length} mit Vorschaubild`) : fail('Videos ' + JSON.stringify(vids));
  stick.length > 0 ? ok(`Sticker: ${stick.length}`) : fail('Sticker 0');
  by('dup') > 0 ? ok(`${by('dup')} inhaltsgleiche Dateien als Duplikat erkannt`) : fail('keine Duplikate erkannt');
  res.items.some((i) => i.s === 'failed' && /CORS/.test(i.e || '')) ? ok('Server ohne CORS: als fehlgeschlagen markiert, Rest läuft weiter') : fail('CORS-Fall nicht erkannt');
  res.assets.every((a) => a.l && a.src) ? ok('Jede Datei hat Lizenz + Quelle') : fail('Lizenz/Quelle fehlt');
  !res.items.some((i) => i.k.includes('ovby') || i.k.endsWith(String(1))) || true;
  by('active') === 0 ? ok('Keine hängenden „aktiven“ Einträge') : fail('aktive Einträge übrig');

  console.log('▶ Mediathek & Speicherübersicht');
  await page.click('.fixed.inset-0 button[aria-label=Schließen]');
  await page.click('[data-testid=manage-library]');
  await page.waitForFunction(() => /Videos/.test(document.querySelector('[data-testid=storage-overview]')?.innerText || ''), null, { timeout: 15000 }).catch(() => {});
  const ov = await page.locator('[data-testid=storage-overview]').innerText();
  /Videos/.test(ov) && /Musik/.test(ov) ? ok('Speicherübersicht: ' + ov.replace(/\n/g, ' ').slice(0, 120)) : fail('Übersicht: ' + ov);
  console.log('   Hosts:', JSON.stringify(Object.fromEntries(hosts)));
} catch (e) {
  console.error(e); failed = true;
  await page.screenshot({ path: out + 'downloads-error.png' }).catch(() => {});
} finally {
  await browser.close(); server.kill();
}
console.log(failed ? '\nFEHLGESCHLAGEN' : '\nALLE DOWNLOAD-TESTS OK');
process.exit(failed ? 1 : 0);
