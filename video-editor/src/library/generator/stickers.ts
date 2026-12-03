// Sticker & Grafiken selbst erzeugen (transparente PNGs): Pfeile, Sprechblasen, Schilder, Formen, Gesichter, Symbole
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Anchor, Ship, Sun, Waves, Palmtree, Plane, MapPin, Camera, Music, Heart, Star, ThumbsUp, Bell, Flame, Sparkles, Crown, Gift, PartyPopper, Zap, Eye, Clock, Trophy, Lightbulb, Rocket, Umbrella, Fish, Compass, Martini, Cake, Smile } from 'lucide-react';

export interface StickerSpec { id: string; name: string; group: string; draw: string; text?: string; color: string; v: number; tags: string[] }

const COLORS: [string, string][] = [['#ffffff', 'weiß'], ['#ffd400', 'gelb'], ['#ff3b5c', 'rot'], ['#2de2e6', 'türkis']];
const WORDS = ['WOW', 'OMG', 'LOL', 'NEU!', 'Krass!', 'Haha', 'Warte…', 'Teil 2', 'Folgen!', 'Like!', 'Ups!', 'Yeah!', 'Boom!', 'Hä?', 'Top!', 'Liebe ❤'];
const BADGES = ['NEU', 'LIVE', 'TEIL 1', 'TEIL 2', 'TEIL 3', 'BREAKING', 'SALE', 'TOP 5', '#1', 'POV', 'STORYTIME', 'FAIL', 'TIPP', 'VORHER', 'NACHHER', 'ENDE'];
const ICONS = { Anker: Anchor, Schiff: Ship, Sonne: Sun, Wellen: Waves, Palme: Palmtree, Flugzeug: Plane, Ort: MapPin, Kamera: Camera, Musik: Music, Herz: Heart, Stern: Star, Daumen: ThumbsUp, Glocke: Bell, Feuer: Flame, Funkeln: Sparkles, Krone: Crown, Geschenk: Gift, Party: PartyPopper, Blitz: Zap, Auge: Eye, Uhr: Clock, Pokal: Trophy, Idee: Lightbulb, Rakete: Rocket, Schirm: Umbrella, Fisch: Fish, Kompass: Compass, Cocktail: Martini, Torte: Cake, Lächeln: Smile } as const;
const FACES = ['lachen', 'freuen', 'staunen', 'traurig', 'verliebt', 'cool', 'zwinkern', 'schreck'];

export function stickerSpecs(): StickerSpec[] {
  const out: StickerSpec[] = [];
  const add = (s: Omit<StickerSpec, 'id'>) => out.push({ ...s, id: `gstk-${s.draw}-${out.length + 1}` });
  for (const [c, cn] of COLORS) for (let v = 0; v < 6; v++) add({ name: `Pfeil ${v + 1} ${cn}`, group: 'Pfeile', draw: 'arrow', color: c, v, tags: ['pfeil', 'hinweis', cn] });
  WORDS.forEach((w, i) => add({ name: `Sprechblase „${w}“`, group: 'Sprechblasen', draw: 'bubble', text: w, color: COLORS[i % 4][0], v: i % 3, tags: ['sprechblase', 'text', 'comic'] }));
  for (let v = 0; v < 3; v++) for (const [c, cn] of COLORS.slice(0, 2)) add({ name: `Leere Sprechblase ${v + 1} ${cn}`, group: 'Sprechblasen', draw: 'bubble', text: '', color: c, v, tags: ['sprechblase', 'leer'] });
  BADGES.forEach((b, i) => add({ name: `Schild „${b}“`, group: 'Schilder', draw: 'badge', text: b, color: ['#ff3b5c', '#ffd400', '#ffffff', '#2de2e6'][i % 4], v: i % 2, tags: ['schild', 'label', 'text'] }));
  for (const [c, cn] of COLORS) {
    add({ name: `Kreis markieren ${cn}`, group: 'Markieren', draw: 'ring', color: c, v: 0, tags: ['kreis', 'markieren', 'hervorheben'] });
    add({ name: `Unterstreichen ${cn}`, group: 'Markieren', draw: 'underline', color: c, v: 0, tags: ['strich', 'markieren'] });
    add({ name: `Haken ${cn}`, group: 'Markieren', draw: 'check', color: c, v: 0, tags: ['richtig', 'häkchen'] });
    add({ name: `Kreuz ${cn}`, group: 'Markieren', draw: 'cross', color: c, v: 0, tags: ['falsch', 'x'] });
  }
  for (const [c, cn] of COLORS) for (const sh of ['stern', 'herz', 'funke', 'explosion', 'blitz']) add({ name: `${sh[0].toUpperCase() + sh.slice(1)} ${cn}`, group: 'Formen', draw: 'shape-' + sh, color: c, v: 0, tags: ['form', sh] });
  FACES.forEach((f, i) => add({ name: `Gesicht ${f}`, group: 'Gesichter', draw: 'face', text: f, color: '#ffd400', v: i, tags: ['emoji', 'gesicht', f] }));
  for (const [name] of Object.entries(ICONS)) for (const [c, cn] of COLORS.slice(0, 3)) add({ name: `${name} ${cn}`, group: 'Symbole', draw: 'icon', text: name, color: c, v: 0, tags: ['symbol', 'icon', name.toLowerCase(), cn] });
  add({ name: 'Abonnieren-Knopf', group: 'Social', draw: 'subscribe', color: '#ff0033', v: 0, tags: ['abonnieren', 'youtube', 'social'] });
  add({ name: 'Folgen-Knopf', group: 'Social', draw: 'follow', color: '#fe2c55', v: 0, tags: ['folgen', 'tiktok', 'social'] });
  add({ name: 'Like-Herz', group: 'Social', draw: 'like', color: '#ff3b5c', v: 0, tags: ['like', 'herz', 'social'] });
  add({ name: 'Glocke (Benachrichtigung)', group: 'Social', draw: 'bellbtn', color: '#ffffff', v: 0, tags: ['glocke', 'social'] });
  return out;
}

const S = 512;
const FONT = '900 {px}px "Anton", "Impact", "Arial Black", system-ui, sans-serif';
const outline = (g: CanvasRenderingContext2D, w = 14) => { g.lineWidth = w; g.strokeStyle = '#000'; g.lineJoin = 'round'; g.lineCap = 'round'; };
function readable(c: string) { const n = parseInt(c.slice(1), 16); const l = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; return l > 150 ? '#111' : '#fff'; }
function fitText(g: CanvasRenderingContext2D, t: string, maxW: number, maxPx: number) {
  let px = maxPx;
  do { g.font = FONT.replace('{px}', String(px)); px -= 4; } while (g.measureText(t).width > maxW && px > 20);
}
function star(g: CanvasRenderingContext2D, cx: number, cy: number, ro: number, ri: number, n: number, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = rot + (i * Math.PI) / n; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
}
function heart(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath(); g.moveTo(cx, cy + s * 0.9);
  g.bezierCurveTo(cx - s * 1.6, cy - s * 0.1, cx - s * 0.6, cy - s * 1.2, cx, cy - s * 0.45);
  g.bezierCurveTo(cx + s * 0.6, cy - s * 1.2, cx + s * 1.6, cy - s * 0.1, cx, cy + s * 0.9); g.closePath();
}
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function shadow(g: CanvasRenderingContext2D) { g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 18; g.shadowOffsetY = 8; }
function noShadow(g: CanvasRenderingContext2D) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; }

async function iconImage(name: string, color: string, stroke: number): Promise<HTMLImageElement> {
  const Comp = (ICONS as any)[name];
  const div = document.createElement('div');
  const root = createRoot(div);
  flushSync(() => root.render(createElement(Comp, { size: 512, color, strokeWidth: stroke })));
  const svg = div.innerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  root.unmount();
  // Safari lehnt SVG-Blob-URLs mit decode() manchmal ab („Loading error“) → Data-URL + onload, 2 Versuche
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  let last: unknown;
  for (let i = 0; i < 2; i++) {
    try {
      return await new Promise<HTMLImageElement>((res, rej) => {
        const img = new Image(64, 64);
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('Symbol nicht ladbar: ' + name));
        img.src = src;
      });
    } catch (e) { last = e; }
  }
  throw last;
}

/** Symbol zeichnen – fehlt es, bleibt der Sticker ohne Symbol (statt das ganze Paket abzubrechen) */
async function tryIcon(name: string, color: string, stroke: number): Promise<HTMLImageElement | null> {
  try { return await iconImage(name, color, stroke); } catch { return null; }
}

/** Einen Sticker auf eine 512×512-Fläche zeichnen */
export async function drawSticker(g: CanvasRenderingContext2D, s: StickerSpec) {
  g.clearRect(0, 0, S, S);
  g.save();
  const c = s.color;
  switch (s.draw) {
    case 'arrow': {
      g.translate(S / 2, S / 2);
      shadow(g);
      g.beginPath();
      if (s.v === 0) { g.moveTo(-190, 0); g.lineTo(150, 0); }
      else if (s.v === 1) { g.moveTo(-180, 120); g.quadraticCurveTo(-60, -170, 150, -40); }
      else if (s.v === 2) { g.moveTo(-190, 60); for (let x = -190; x <= 140; x += 10) g.lineTo(x, 40 * Math.sin(x / 35)); }
      else if (s.v === 3) { g.moveTo(0, 200); g.lineTo(0, -150); }
      else if (s.v === 4) { g.arc(-30, 30, 150, Math.PI * 0.9, Math.PI * 2.05); }
      else { g.moveTo(-170, -150); g.lineTo(120, 120); }
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = '#000'; g.lineWidth = 58; g.stroke(); noShadow(g);
      g.strokeStyle = c; g.lineWidth = 34; g.stroke();
      // Spitze an der Endrichtung
      const tip: [number, number, number][] = [[150, 0, 0], [150, -40, -0.35], [140, 40 * Math.sin(140 / 35), 0.6], [0, -150, -Math.PI / 2], [-30 + 150 * Math.cos(Math.PI * 2.05), 30 + 150 * Math.sin(Math.PI * 2.05), Math.PI * 0.55], [120, 120, Math.PI / 4]];
      const [tx, ty, ta] = tip[s.v];
      g.translate(tx, ty); g.rotate(ta);
      g.beginPath(); g.moveTo(70, 0); g.lineTo(-40, -70); g.lineTo(-40, 70); g.closePath();
      outline(g, 22); g.stroke(); g.fillStyle = c; g.fill();
      break;
    }
    case 'bubble': {
      shadow(g);
      g.beginPath();
      if (s.v === 0) { g.ellipse(256, 230, 220, 160, 0, 0, Math.PI * 2); g.moveTo(170, 360); g.lineTo(110, 470); g.lineTo(250, 380); }
      else if (s.v === 1) star(g, 256, 240, 240, 175, 14);
      else { for (const [x, y, r] of [[180, 220, 110], [290, 190, 120], [350, 270, 95], [220, 300, 100], [140, 290, 70]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); } g.moveTo(130, 420); g.arc(120, 420, 22, 0, Math.PI * 2); g.moveTo(92, 470); g.arc(85, 470, 13, 0, Math.PI * 2); }
      outline(g, 22); g.stroke(); noShadow(g); g.fillStyle = c; g.fill();
      if (s.text) { fitText(g, s.text, 330, 130); g.fillStyle = readable(c); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.text, 256, 240); }
      break;
    }
    case 'badge': {
      fitText(g, s.text!, 400, 120);
      const w = Math.min(470, g.measureText(s.text!).width + 90), h = 160;
      g.translate(256, 256); g.rotate(s.v ? -0.08 : 0.05);
      shadow(g); rr(g, -w / 2, -h / 2, w, h, s.v ? 80 : 26); outline(g, 18); g.stroke(); noShadow(g); g.fillStyle = c; g.fill();
      g.fillStyle = readable(c); g.textAlign = 'center'; g.textBaseline = 'middle';
      if (s.text === 'LIVE') { g.fillStyle = '#fff'; g.beginPath(); g.arc(-w / 2 + 50, 0, 18, 0, Math.PI * 2); g.fill(); g.fillText('LIVE', 25, 6); }
      else g.fillText(s.text!, 0, 6);
      break;
    }
    case 'ring': g.translate(256, 256); g.rotate(-0.2); g.beginPath(); g.ellipse(0, 0, 220, 150, 0, 0.2, Math.PI * 2.15); outline(g, 34); g.stroke(); g.strokeStyle = c; g.lineWidth = 18; g.stroke(); break;
    case 'underline': g.beginPath(); g.moveTo(40, 280); g.bezierCurveTo(160, 240, 330, 300, 470, 250); g.moveTo(80, 320); g.bezierCurveTo(200, 290, 340, 330, 440, 300); outline(g, 40); g.stroke(); g.strokeStyle = c; g.lineWidth = 22; g.stroke(); break;
    case 'check': g.beginPath(); g.moveTo(110, 270); g.lineTo(215, 380); g.lineTo(410, 130); shadow(g); outline(g, 90); g.stroke(); noShadow(g); g.strokeStyle = c; g.lineWidth = 56; g.stroke(); break;
    case 'cross': g.beginPath(); g.moveTo(130, 130); g.lineTo(382, 382); g.moveTo(382, 130); g.lineTo(130, 382); shadow(g); outline(g, 90); g.stroke(); noShadow(g); g.strokeStyle = c; g.lineWidth = 56; g.stroke(); break;
    case 'shape-stern': shadow(g); star(g, 256, 270, 220, 95, 5); outline(g, 22); g.stroke(); noShadow(g); g.fillStyle = c; g.fill(); break;
    case 'shape-herz': shadow(g); heart(g, 256, 270, 190); outline(g, 22); g.stroke(); noShadow(g); g.fillStyle = c; g.fill(); break;
    case 'shape-funke': shadow(g); star(g, 256, 256, 230, 45, 4); outline(g, 18); g.stroke(); noShadow(g); g.fillStyle = c; g.fill(); star(g, 410, 120, 60, 14, 4); g.stroke(); g.fill(); break;
    case 'shape-explosion': shadow(g); star(g, 256, 256, 240, 150, 12, 0.1); outline(g, 22); g.stroke(); noShadow(g); g.fillStyle = c; g.fill(); break;
    case 'shape-blitz': shadow(g); g.beginPath(); [[300, 30], [120, 290], [240, 290], [190, 480], [400, 200], [270, 200], [340, 30]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); outline(g, 22); g.stroke(); noShadow(g); g.fillStyle = c; g.fill(); break;
    case 'face': {
      shadow(g); g.beginPath(); g.arc(256, 256, 210, 0, Math.PI * 2); outline(g, 18); g.stroke(); noShadow(g);
      const gr = g.createRadialGradient(200, 180, 40, 256, 256, 220); gr.addColorStop(0, '#ffe766'); gr.addColorStop(1, '#ffb800'); g.fillStyle = gr; g.fill();
      g.fillStyle = '#3a2200'; g.strokeStyle = '#3a2200'; g.lineWidth = 16; g.lineCap = 'round';
      const eyes = (fn: (x: number) => void) => { fn(180); fn(332); };
      switch (s.text) {
        case 'lachen': eyes((x) => { g.beginPath(); g.arc(x, 210, 30, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }); g.beginPath(); g.moveTo(140, 290); g.quadraticCurveTo(256, 430, 372, 290); g.closePath(); g.fill(); break;
        case 'freuen': eyes((x) => { g.beginPath(); g.ellipse(x, 205, 20, 32, 0, 0, Math.PI * 2); g.fill(); }); g.beginPath(); g.arc(256, 280, 100, 0.2, Math.PI - 0.2); g.stroke(); break;
        case 'staunen': eyes((x) => { g.beginPath(); g.ellipse(x, 200, 24, 38, 0, 0, Math.PI * 2); g.fill(); }); g.beginPath(); g.ellipse(256, 340, 40, 55, 0, 0, Math.PI * 2); g.fill(); break;
        case 'traurig': eyes((x) => { g.beginPath(); g.ellipse(x, 215, 18, 28, 0, 0, Math.PI * 2); g.fill(); }); g.beginPath(); g.arc(256, 380, 80, Math.PI + 0.4, -0.4); g.stroke(); g.fillStyle = '#4fc3ff'; g.beginPath(); g.ellipse(340, 270, 14, 24, 0, 0, Math.PI * 2); g.fill(); break;
        case 'verliebt': g.fillStyle = '#ff2d55'; eyes((x) => { heart(g, x, 215, 45); g.fill(); }); g.fillStyle = '#3a2200'; g.beginPath(); g.arc(256, 290, 90, 0.2, Math.PI - 0.2); g.stroke(); break;
        case 'cool': g.fillStyle = '#111'; rr(g, 110, 170, 130, 75, 30); g.fill(); rr(g, 272, 170, 130, 75, 30); g.fill(); g.fillRect(230, 185, 52, 16); g.beginPath(); g.arc(256, 300, 85, 0.3, Math.PI - 0.6); g.stroke(); break;
        case 'zwinkern': g.beginPath(); g.ellipse(180, 205, 20, 32, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(305, 210); g.lineTo(360, 210); g.stroke(); g.beginPath(); g.arc(256, 290, 95, 0.25, Math.PI - 0.25); g.stroke(); break;
        default: eyes((x) => { g.beginPath(); g.arc(x, 205, 34, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.fillStyle = '#3a2200'; g.beginPath(); g.arc(x, 205, 14, 0, Math.PI * 2); g.fill(); }); g.beginPath(); rr(g, 186, 310, 140, 90, 40); g.fill();
      }
      break;
    }
    case 'icon': {
      const [black, col] = await Promise.all([tryIcon(s.text!, '#000000', 4.2), tryIcon(s.text!, c, 2.2)]);
      if (!col) throw new Error('SKIP');
      if (black) { shadow(g); g.drawImage(black, 36, 36, 440, 440); noShadow(g); }
      g.drawImage(col, 36, 36, 440, 440);
      break;
    }
    case 'subscribe': case 'follow': {
      const t = s.draw === 'subscribe' ? 'ABONNIEREN' : '+ FOLGEN';
      fitText(g, t, 380, 92); shadow(g); rr(g, 36, 186, 440, 140, 30); g.fillStyle = c; g.fill(); noShadow(g);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 262);
      break;
    }
    case 'like': shadow(g); g.beginPath(); g.arc(256, 256, 200, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); noShadow(g); heart(g, 256, 270, 120); g.fillStyle = c; g.fill(); break;
    case 'bellbtn': { shadow(g); g.beginPath(); g.arc(256, 256, 200, 0, Math.PI * 2); g.fillStyle = '#222'; g.fill(); noShadow(g); const b = await tryIcon('Glocke', '#ffffff', 2.4); if (b) g.drawImage(b, 136, 136, 240, 240); break; }
  }
  g.restore();
}
export const STICKER_SIZE = S;
