// Offline-Untertitel: Modell über (nachgebildeten) Huggingface-Server laden, dann im Flugmodus
// Voiceover (Fake-Mikrofon mit Sprachdatei) aufnehmen und transkribieren.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(out, { recursive: true });
const MODEL_DIR = process.env.WHISPER_DIR; // Ordner mit config.json, onnx/… (nur für den Test)
if (!MODEL_DIR || !existsSync(MODEL_DIR + '/config.json')) { console.log('WHISPER_DIR fehlt – Test übersprungen'); process.exit(0); }
const speech = fileURLToPath(new URL('./fixtures/speech.wav', import.meta.url));
const PORT = 4180, BASE = `http://localhost:${PORT}/`;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root });
await new Promise((r) => setTimeout(r, 3000));
let failed = false;
const ok = (s) => console.log('  ✓', s);
const fail = (s) => { console.log('  ✗', s); failed = true; };
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${speech}`, '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1, permissions: ['microphone'], serviceWorkers: 'block' });
let hfHits = 0, external = [], blockExternal = false;
await ctx.route('https://huggingface.co/**', (route) => {
  if (blockExternal) return route.abort('internetdisconnected');
  hfHits++;
  const f = new URL(route.request().url()).pathname.split('/resolve/main/')[1];
  const p = `${MODEL_DIR}/${f}`;
  if (!existsSync(p)) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ status: 200, body: readFileSync(p), headers: { 'access-control-allow-origin': '*' } });
});
const page = await ctx.newPage();
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u); });
page.on('pageerror', (e) => console.log('   [pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('   [console]', m.text().slice(0, 200)); });
try {
  console.log('▶ Modell im Download-Center laden');
  await page.goto(BASE);
  await page.click('[data-testid=open-downloads-home]');
  await page.click('[data-testid=model-download]');
  await page.waitForFunction(() => /✓ geladen/.test(document.querySelector("[data-testid=model-status]")?.textContent || ''), null, { timeout: 120000 });
  ok(`Modell geladen (${hfHits} Dateien)`);
  await page.click('.fixed.inset-0 button[aria-label=Schließen]');

  // Ab hier: jede externe Anfrage schlägt fehl (wie im Flugmodus). Hinweis: setOffline() ginge hier
  // nicht, weil der Service Worker für das Abfangen der Modell-Anfragen abgeschaltet ist.
  console.log('▶ Externe Hosts gesperrt – Voiceover aufnehmen');
  blockExternal = true;
  const before = external.length;
  await page.click('[data-testid=new-project]');
  await page.click('[data-testid=np-create]');
  await page.click('[data-testid=main-audio]');
  await page.click('[data-testid=record]');
  await page.waitForTimeout(600);
  await page.locator('label:has-text("Countdown") input').uncheck();
  await page.click('[data-testid=rec-start]');
  await page.waitForTimeout(6500);
  await page.click('[data-testid=rec-stop]');
  await page.waitForSelector('[data-testid=clip-voice]', { timeout: 30000 });
  ok('Voiceover aufgenommen (inkl. automatischem Säubern)');
  await page.click('[data-testid=sheet-close]').catch(() => {});

  console.log('▶ Auto-Untertitel (offline)');
  if (await page.locator('[data-testid=tool-back]').isVisible()) await page.click('[data-testid=tool-back]');
  await page.click('[data-testid=main-text]');
  await page.click('[data-testid=auto-subs]');
  await page.click('[data-testid=lang-english]');
  const t0 = Date.now();
  await page.click('[data-testid=subs-run]');
  await page.waitForSelector('[data-testid=subs-text]', { timeout: 150000 });
  const text = await page.locator('[data-testid=subs-text]').innerText();
  console.log(`   ${((Date.now() - t0) / 1000).toFixed(1)} s · ${text}`);
  /ship|harbo|night|nobody/i.test(text) ? ok('Sprache erkannt') : fail('Text falsch: ' + text);
  await page.click('.fixed.inset-0 button[aria-label=Schließen]');
  const n = await page.locator('[data-testid=clip-text]').count();
  n >= 2 ? ok(`${n} Untertitel-Karten auf der Text-Spur`) : fail('Karten: ' + n);
  // Wort-Highlight sichtbar? Zu einer Karte springen und Vorschau prüfen
  await page.click('[data-testid=sheet-close]').catch(() => {});
  // Abspielkopf mitten in die zweite Karte → ein Wort muss gelb hervorgehoben sein
  const card = page.locator('[data-testid=clip-text]').nth(1);
  const range = await card.evaluate((el) => el.textContent);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Home');
  // Mitte der zweiten Karte: aus der Timeline-Position berechnen
  const mid = await card.evaluate((el) => { const tl = document.querySelector('[data-testid=timeline]'); const z = +tl.dataset.zoom; const pad = tl.clientWidth / 2; return (parseFloat(el.style.left) - pad + el.getBoundingClientRect().width / 2) / z; });
  for (let i = 0; i < Math.round(mid * 30); i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(700);
  console.log('   Karte:', range, '· Abspielkopf', mid.toFixed(2), 's');
  const png = (await page.locator('[data-testid=preview-canvas]').screenshot()).toString('base64');
  const yellow = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 170 && d[i + 2] < 80) n++;
    return n;
  }, png);
  yellow > 50 ? ok(`Wort-Highlight sichtbar (${yellow} gelbe Pixel)`) : fail('kein gelbes Wort (' + yellow + ')');
  await page.screenshot({ path: out + 'subtitles.png' });
  external.length === before ? ok('Erkennung ohne Netzwerkanfrage') : fail('Netz: ' + external.slice(before).join(', '));
} catch (e) {
  console.error(e); failed = true;
  await page.screenshot({ path: out + 'subtitles-error.png' }).catch(() => {});
} finally {
  await browser.close(); server.kill();
}
console.log(failed ? '\nFEHLGESCHLAGEN' : '\nUNTERTITEL-TEST OK');
process.exit(failed ? 1 : 0);
