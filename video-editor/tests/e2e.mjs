// End-to-End-Test: baut nichts, erwartet `npm run build` vorher.
// Startet `vite preview`, testet Offline-Fähigkeit, Import, Editor, Aufnahme und Export.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('./out/', import.meta.url));
const fx = (n) => fileURLToPath(new URL('./fixtures/' + n, import.meta.url));
mkdirSync(out, { recursive: true });
const PORT = 4173;
const BASE = `http://localhost:${PORT}/`;
const ONLY = process.argv[2] || 'all';

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res) => { server.stdout.on('data', (d) => { if (String(d).includes('localhost')) res(); }); setTimeout(res, 8000); });

const step = (s) => console.log('▶', s);
const ok = (s) => console.log('  ✓', s);
let failed = false;
const fail = (s) => { console.log('  ✗', s); failed = true; };

const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'],
});
const ctx = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1, permissions: ['microphone'] });
const page = await ctx.newPage();
const external = [];
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u); });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('   [console]', m.type(), m.text().slice(0, 300)); });
page.on('pageerror', (e) => console.log('   [pageerror]', e.message));

try {
  step('App laden & Service Worker');
  await page.goto(BASE);
  await page.waitForSelector('[data-testid=new-project]');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  await page.reload();
  await page.waitForSelector('[data-testid=new-project]');
  const cached = await page.evaluate(async () => { const keys = await caches.keys(); let n = 0; for (const k of keys) n += (await (await caches.open(k)).keys()).length; return n; });
  cached > 40 ? ok(`Precache: ${cached} Dateien`) : fail(`Precache nur ${cached}`);
  const opfs = await page.evaluate(async () => !!(await navigator.storage.getDirectory()));
  opfs ? ok('OPFS verfügbar') : fail('kein OPFS');

  step('Offline neu laden');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-testid=new-project]', { timeout: 10000 });
  ok('App startet offline');

  step('Mediathek: Demo-Paket + ZIP-Import');
  await page.click('[data-testid=manage-library]');
  await page.click('[data-testid=demo-pack]');
  await page.waitForFunction(() => document.body.innerText.includes('Demo-Paket installiert'), null, { timeout: 60000 });
  ok('Demo-Paket erzeugt');
  await page.setInputFiles('[data-testid=zip-input]', fx('testpack.zip'));
  await page.waitForFunction(() => /\d+ Medien aus testpack\.zip importiert/.test(document.body.innerText), null, { timeout: 60000 });
  const n = await page.evaluate(() => document.body.innerText.match(/(\d+) Medien aus testpack/)?.[1]);
  n === '4' ? ok('ZIP: 4 Medien importiert (3 aus library.json + 1 ohne Eintrag)') : fail('ZIP-Import Anzahl ' + n);
  await page.screenshot({ path: out + '01-library.png' });
  await page.keyboard.press('Escape');
  await page.click('.fixed.inset-0 button[aria-label=Schließen]');

  step('Projekt anlegen');
  await page.click('[data-testid=new-project]');
  await page.waitForSelector('[data-testid=preview-canvas]');
  ok('Editor offen');

  // Eigenes Video importieren
  await page.click('[data-testid=tab-user]');
  await page.setInputFiles('[data-testid=user-file-input]', fx('clip.webm'));
  await page.waitForSelector('[data-testid=thumb]', { timeout: 20000 });
  ok('Video aus „Fotos“ importiert');

  step('Clips hinzufügen');
  await page.click('[data-testid=tab-image]');
  const thumbs = page.locator('[data-testid=thumb] [data-testid=add-asset]');
  await thumbs.nth(0).click();
  await thumbs.nth(1).click();
  await page.click('[data-testid=tab-user]');
  await page.locator('[data-testid=thumb] [data-testid=add-asset]').first().click();
  await page.click('[data-testid=tab-image]');
  await page.locator('[data-testid=lib-search]').fill('testbild');
  await page.locator('[data-testid=thumb] [data-testid=add-asset]').first().click();
  const vids = await page.locator('[data-testid=clip-video]').count();
  vids === 4 ? ok('4 Clips auf der Video-Spur') : fail('Video-Clips: ' + vids);

  await page.click('[data-testid=tab-music]');
  await page.locator('[data-testid=lib-search]').fill('episch');
  await page.locator('[data-testid=audio-row] [data-testid=add-asset]').first().click();
  await page.click('[data-testid=tab-sfx]');
  await page.locator('[data-testid=audio-row] [data-testid=add-asset]').first().click();
  await page.click('[data-testid=tab-overlay]');
  await page.locator('[data-testid=thumb] [data-testid=add-asset]').first().click();
  await page.click('[data-testid=tab-text]');
  await page.locator('[data-testid=add-text]').first().click();
  await page.locator('[data-testid=text-content]').fill('DIE NACHT AUF SEE');
  ok('Musik, Sound, Overlay, Text hinzugefügt');

  step('Übergänge & Filter');
  await page.locator('[data-testid=clip-video]').nth(1).click();
  await page.click('[data-testid=tab-transitions]');
  await page.click('[data-testid=tr-glitch]');
  await page.locator('[data-testid=clip-video]').nth(2).click();
  await page.click('[data-testid=tr-circle]');
  await page.locator('[data-testid=clip-video]').nth(3).click();
  await page.click('[data-testid=tr-slideleft]');
  await page.click('[data-testid=filter-cinematic]');
  ok('3 Übergänge + Filter gesetzt');

  step('Undo/Redo');
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=timeline]').click({ position: { x: 5, y: 5 } }).catch(() => {});
  const before = await page.locator('[data-testid^=clip-]').count();
  await page.locator('[data-testid=clip-video]').first().click();
  await page.click('[data-testid=delete]');
  const afterDel = await page.locator('[data-testid^=clip-]').count();
  await page.keyboard.press('Control+z');
  const afterUndo = await page.locator('[data-testid^=clip-]').count();
  await page.keyboard.press('Control+Shift+z');
  const afterRedo = await page.locator('[data-testid^=clip-]').count();
  await page.keyboard.press('Control+z');
  afterDel === before - 1 && afterUndo === before && afterRedo === before - 1 ? ok(`Löschen/Undo/Redo (${before}→${afterDel}→${afterUndo}→${afterRedo})`) : fail(`Undo ${before}/${afterDel}/${afterUndo}/${afterRedo}`);

  step('Teilen (Split)');
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window).__seek?.(1.5));
  await page.keyboard.press('Home');
  for (let i = 0; i < 45; i++) await page.keyboard.press('ArrowRight');
  await page.locator('[data-testid=clip-video]').first().click();
  await page.keyboard.press('s');
  const v2 = await page.locator('[data-testid=clip-video]').count();
  v2 === 5 ? ok('Clip bei 1,5 s geteilt') : fail('Split: ' + v2);

  step('Voiceover aufnehmen (Fake-Mikrofon)');
  await page.keyboard.press('Home');
  await page.click('[data-testid=record]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + '02-recorder.png' });
  await page.locator('label:has-text("Countdown") input').uncheck();
  await page.click('[data-testid=rec-start]');
  await page.waitForTimeout(2500);
  await page.click('[data-testid=rec-stop]');
  await page.waitForSelector('[data-testid=clip-voice]', { timeout: 10000 });
  ok('Voiceover-Clip auf der Spur');

  step('Wiedergabe');
  await page.keyboard.press('Home');
  await page.keyboard.press('Space');
  await page.waitForTimeout(1500);
  await page.keyboard.press('Space');
  const t = await page.evaluate(() => document.querySelector('.tabular-nums')?.textContent);
  ok('Wiedergabe-Zeit ' + t);
  // Mitten in einen Übergang springen und Bild prüfen
  await page.screenshot({ path: out + '03-editor.png' });

  // Pixel prüfen: Vorschau nicht schwarz
  const png = (await page.locator('[data-testid=preview-canvas]').screenshot()).toString('base64');
  const lum = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const t = document.createElement('canvas'); t.width = 36; t.height = 64;
    const g = t.getContext('2d'); g.drawImage(img, 0, 0, 36, 64);
    const d = g.getImageData(0, 0, 36, 64).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    return s / (d.length / 4) / 3;
  }, png);
  lum > 10 ? ok('Vorschau zeigt Bild (Helligkeit ' + lum.toFixed(0) + ')') : fail('Vorschau schwarz (' + lum + ')');

  if (ONLY !== 'noexport') {
    step('Export');
    await page.click('[data-testid=export]');
    await page.waitForSelector('[data-testid=export-start]:not([disabled])');
    const caps = await page.locator('.chip:has-text("Video:")').textContent();
    console.log('   ', caps);
    const t0 = Date.now();
    await page.click('[data-testid=export-start]');
    await page.waitForSelector('[data-testid=export-done]', { timeout: 600000 });
    console.log('   Exportdauer', ((Date.now() - t0) / 1000).toFixed(1), 's');
    const b64 = await page.evaluate(async () => {
      const v = document.querySelector('[data-testid=export-done] video');
      const b = await (await fetch(v.src)).blob();
      const r = new FileReader();
      return new Promise((res) => { r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(b); });
    });
    writeFileSync(out + 'export.mp4', Buffer.from(b64, 'base64'));
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', out + 'export.mp4']).toString());
    const vs = probe.streams.find((s) => s.codec_type === 'video');
    const as = probe.streams.find((s) => s.codec_type === 'audio');
    vs?.codec_name === 'h264' && vs.width === 1080 && vs.height === 1920 ? ok(`Video h264 1080x1920 ${vs.r_frame_rate}`) : fail('Video-Stream ' + JSON.stringify(vs && { c: vs.codec_name, w: vs.width, h: vs.height }));
    as?.codec_name === 'aac' ? ok(`Audio aac ${as.sample_rate} Hz ${as.channels}ch`) : fail('Audio-Stream ' + as?.codec_name);
    console.log('    Dauer', probe.format.duration, 's, Größe', probe.format.size);
    await page.screenshot({ path: out + '04-export.png' });
  }

  if (ONLY === 'all' || ONLY === 'ffmpeg') {
    step('Export über ffmpeg.wasm (Fallback ohne WebCodecs)');
    await page.click('.fixed.inset-0 button[aria-label=Schließen]').catch(() => {});
    await page.click('[data-testid=back]');
    await page.click('[data-testid=new-project]');
    await page.click('[data-testid=tab-image]');
    await page.locator('[data-testid=lib-search]').fill('ozean');
    await page.locator('[data-testid=thumb] [data-testid=add-asset]').first().click();
    await page.click('[data-testid=tab-text]');
    await page.locator('[data-testid=add-text]').nth(1).click();
    await page.click('[data-testid=export]');
    await page.waitForSelector('[data-testid=export-start]:not([disabled])');
    await page.locator('label:has-text("ffmpeg.wasm erzwingen") input').check();
    const t1 = Date.now();
    await page.click('[data-testid=export-start]');
    await page.waitForSelector('[data-testid=export-done]', { timeout: 900000 });
    console.log('   Exportdauer (3 s Video)', ((Date.now() - t1) / 1000).toFixed(1), 's');
    const b64 = await page.evaluate(async () => {
      const v = document.querySelector('[data-testid=export-done] video');
      const b = await (await fetch(v.src)).blob();
      const r = new FileReader();
      return new Promise((res) => { r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(b); });
    });
    writeFileSync(out + 'export-ffmpeg.mp4', Buffer.from(b64, 'base64'));
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', out + 'export-ffmpeg.mp4']).toString());
    const vs = probe.streams.find((s) => s.codec_type === 'video');
    const as = probe.streams.find((s) => s.codec_type === 'audio');
    vs?.codec_name === 'h264' && vs.width === 1080 && as?.codec_name === 'aac' ? ok(`ffmpeg-Export: h264 ${vs.width}x${vs.height} + aac, ${probe.format.duration}s`) : fail('ffmpeg-Export ' + JSON.stringify(probe.streams.map((s) => s.codec_name)));
  }

  external.length ? fail('Externe Anfragen: ' + external.join(', ')) : ok('Keine einzige externe Netzwerkanfrage');
} catch (e) {
  console.error(e);
  failed = true;
  await page.screenshot({ path: out + 'error.png' }).catch(() => {});
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? '\nFEHLGESCHLAGEN' : '\nALLE TESTS OK');
process.exit(failed ? 1 : 0);
