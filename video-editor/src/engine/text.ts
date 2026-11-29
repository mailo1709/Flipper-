import { marqueeOffset } from './effects';
import type { TextStyle } from '../types';

export const FONTS: { family: string; label: string; weight?: number }[] = [
  { family: 'Montserrat', label: 'Montserrat' },
  { family: 'Anton', label: 'Anton' },
  { family: 'Bebas Neue', label: 'Bebas Neue' },
  { family: 'Oswald', label: 'Oswald' },
  { family: 'Bangers', label: 'Bangers' },
  { family: 'Permanent Marker', label: 'Marker' },
  { family: 'Playfair Display', label: 'Playfair' },
  { family: 'Pacifico', label: 'Pacifico' },
  { family: 'Creepster', label: 'Creepster (Horror)' },
  { family: 'Inter', label: 'Inter' },
];

export function defaultText(kind: 'title' | 'subtitle', content?: string): TextStyle {
  const title = kind === 'title';
  return {
    content: content ?? (title ? 'DEIN TITEL' : 'Hier steht dein Untertitel'),
    font: title ? 'Anton' : 'Montserrat',
    size: title ? 120 : 58,
    color: '#ffffff',
    bold: !title,
    italic: false,
    align: 'center',
    x: 0.5,
    y: title ? 0.3 : 0.72,
    maxWidth: 0.86,
    outlineColor: '#000000',
    outlineWidth: title ? 6 : 0,
    shadowColor: 'rgba(0,0,0,0.7)',
    shadowBlur: title ? 20 : 8,
    shadowOffset: 4,
    box: !title,
    boxColor: 'rgba(0,0,0,0.55)',
    uppercase: title,
    animIn: title ? 'pop' : 'fade',
    animOut: 'fade',
    animDuration: 0.35,
    kind,
  };
}

export const TEXT_PRESETS: { label: string; style: Partial<TextStyle> & { kind: 'title' | 'subtitle' } }[] = [
  { label: 'Titel Fett', style: { kind: 'title' } },
  { label: 'Untertitel', style: { kind: 'subtitle' } },
  { label: 'Gelb TikTok', style: { kind: 'subtitle', box: false, color: '#facc15', outlineWidth: 8, outlineColor: '#000000', font: 'Montserrat', size: 72, uppercase: true, animIn: 'pop' } },
  { label: 'Horror', style: { kind: 'title', font: 'Creepster', color: '#dc2626', outlineWidth: 0, shadowColor: '#000', shadowBlur: 30, size: 140 } },
  { label: 'Kino', style: { kind: 'title', font: 'Playfair Display', uppercase: false, outlineWidth: 0, size: 96, italic: true, animIn: 'blur', animOut: 'blur', animDuration: 0.8 } },
  { label: 'Comic', style: { kind: 'title', font: 'Bangers', color: '#fde047', outlineColor: '#7c2d12', outlineWidth: 10, size: 130 } },
  { label: 'Schreibmaschine', style: { kind: 'subtitle', animIn: 'typewriter', animDuration: 1.2, box: true, font: 'Inter' } },
  { label: 'Karaoke-Untertitel', style: { kind: 'subtitle', box: false, color: '#ffffff', highlightColor: '#facc15', outlineWidth: 7, font: 'Montserrat', bold: true, size: 70, uppercase: true, animIn: 'pop', animDuration: 0.2 } },
  { label: 'Neon', style: { kind: 'title', font: 'Bebas Neue', color: '#f0abfc', outlineWidth: 0, shadowColor: '#d946ef', shadowBlur: 40, shadowOffset: 0, size: 130, animIn: 'blur' } },
  { label: 'Breaking News', style: { kind: 'subtitle', font: 'Oswald', bold: true, uppercase: true, box: true, boxColor: 'rgba(220,38,38,0.95)', size: 64, y: 0.85, animIn: 'slideup' } },
  { label: 'Zitat', style: { kind: 'title', font: 'Playfair Display', italic: true, uppercase: false, outlineWidth: 0, size: 78, content: '„Dein Zitat hier“', animIn: 'fade', animDuration: 0.8 } },
  { label: 'Kapitel', style: { kind: 'title', font: 'Bebas Neue', size: 90, content: 'KAPITEL 1', y: 0.45, outlineWidth: 0, shadowBlur: 0, box: true, boxColor: 'rgba(0,0,0,0.7)', animIn: 'zoom' } },
  { label: 'Große Zahl', style: { kind: 'title', font: 'Anton', size: 260, content: '3', y: 0.45, animIn: 'pop', animOut: 'zoom' } },
  { label: 'Warnung', style: { kind: 'subtitle', font: 'Oswald', bold: true, uppercase: true, box: true, boxColor: 'rgba(250,204,21,0.95)', color: '#111111', size: 58, content: '⚠ Achtung Spoiler', y: 0.15, animIn: 'pop' } },
  { label: 'Handschrift', style: { kind: 'title', font: 'Permanent Marker', uppercase: false, size: 96, outlineWidth: 0, shadowBlur: 12, content: 'Ganz ehrlich…', animIn: 'typewriter', animDuration: 1 } },
  { label: 'Elegant', style: { kind: 'title', font: 'Pacifico', uppercase: false, size: 92, outlineWidth: 0, color: '#fde68a', content: 'Sommernacht', animIn: 'blur', animDuration: 0.9 } },
  { label: 'Minimal', style: { kind: 'subtitle', font: 'Inter', bold: false, box: false, outlineWidth: 0, shadowBlur: 6, size: 48, uppercase: false, animIn: 'fade' } },
  { label: 'Retro', style: { kind: 'title', font: 'Bangers', color: '#22d3ee', outlineColor: '#db2777', outlineWidth: 8, size: 120, animIn: 'slidedown' } },
  { label: 'Hook oben', style: { kind: 'title', font: 'Montserrat', bold: true, size: 76, y: 0.16, uppercase: false, box: true, boxColor: 'rgba(255,255,255,0.95)', color: '#111111', outlineWidth: 0, shadowBlur: 0, content: 'Wusstest du, dass …?', animIn: 'pop' } },
  { label: 'Teil 2', style: { kind: 'subtitle', font: 'Oswald', bold: true, size: 56, x: 0.82, y: 0.08, box: true, boxColor: 'rgba(0,0,0,0.6)', content: 'Teil 2', uppercase: true, animIn: 'fade' } },
  { label: 'Grusel-Untertitel', style: { kind: 'subtitle', font: 'Creepster', box: false, color: '#f87171', outlineWidth: 4, size: 64, uppercase: false, animIn: 'blur' } },
];

export async function ensureFont(family: string) {
  try { await (document as any).fonts?.load(`64px "${family}"`); await (document as any).fonts?.load(`bold 64px "${family}"`); } catch {}
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

/**
 * Zeichnet Text in ein Canvas in Ausgabegröße. charsFrac für Schreibmaschine.
 * Liefert den Mittelpunkt des Textblocks (normiert), als Pivot für Animationen.
 */
/** Index des gerade gesprochenen Wortes (Wort-für-Wort-Untertitel) oder -1 */
export function activeWord(s: TextStyle, local: number): number {
  if (!s.words?.length) return -1;
  for (let i = s.words.length - 1; i >= 0; i--) if (local >= s.words[i].s) return local <= s.words[i].e + 0.25 || i === s.words.length - 1 ? i : -1;
  return -1;
}

export function drawText(ctx: CanvasRenderingContext2D, s: TextStyle, W: number, H: number, charsFrac = 1, active = -1, opts: { words?: number; marquee?: { local: number; speed: number } } = {}): { cx: number; cy: number } {
  if (opts.marquee) s = { ...s, align: 'center' };
  const k = Math.min(W, H) / 1080;
  const size = s.size * k;
  ctx.save();
  ctx.font = `${s.italic ? 'italic ' : ''}${s.bold ? 'bold ' : ''}${size}px "${s.font}", sans-serif`;
  ctx.textBaseline = 'middle';
  let content = s.uppercase ? s.content.toUpperCase() : s.content;
  // Lauftext: eine Zeile, die durchs Bild läuft
  const lines = opts.marquee ? [content.replace(/\s*\n\s*/g, '   ')] : wrap(ctx, content, s.maxWidth * W);
  if (opts.words !== undefined && opts.words < 1) {
    // Wort für Wort: nur die ersten n Wörter zeigen
    const total = lines.join(' ').split(/\s+/).filter(Boolean).length;
    let n = Math.ceil(total * Math.max(0, opts.words));
    for (let i = 0; i < lines.length; i++) {
      const ws = lines[i].split(' ').filter(Boolean);
      if (n >= ws.length) { n -= ws.length; continue; }
      lines[i] = ws.slice(0, n).join(' ');
      lines.length = i + 1;
      break;
    }
  }
  if (charsFrac < 1) {
    let n = Math.floor(content.replace(/\s+/g, ' ').length * charsFrac);
    for (let i = 0; i < lines.length; i++) {
      if (n >= lines[i].length) { n -= lines[i].length + 1; continue; }
      lines[i] = lines[i].slice(0, Math.max(0, n));
      lines.length = i + 1;
      break;
    }
  }
  // Wortindex, mit dem jede Zeile beginnt (für das Highlight)
  const lineStart: number[] = [];
  { let n = 0; for (const ln of lines) { lineStart.push(n); n += ln.split(' ').filter(Boolean).length; } }
  const lh = size * 1.18;
  const blockH = lh * lines.length;
  let cx = s.x * W;
  if (opts.marquee) {
    const tw = ctx.measureText(lines[0] || '').width / W;
    cx = (0.5 + marqueeOffset(opts.marquee.local, opts.marquee.speed, tw)) * W;
  }
  const cy = s.y * H;
  const top = cy - blockH / 2 + lh / 2;
  ctx.textAlign = s.align;
  const ax = s.align === 'center' ? cx : s.align === 'left' ? cx - (s.maxWidth * W) / 2 : cx + (s.maxWidth * W) / 2;
  if (s.box) {
    ctx.fillStyle = s.boxColor;
    const pad = size * 0.28;
    lines.forEach((ln, i) => {
      if (!ln) return;
      const w = ctx.measureText(ln).width;
      const x0 = s.align === 'center' ? ax - w / 2 : s.align === 'left' ? ax : ax - w;
      const y0 = top + i * lh - lh / 2;
      roundRect(ctx, x0 - pad, y0 + lh * 0.04, w + pad * 2, lh * 0.98, size * 0.22);
      ctx.fill();
    });
  }
  lines.forEach((ln, i) => {
    const y = top + i * lh;
    if (s.shadowBlur > 0 || s.shadowOffset > 0) {
      ctx.shadowColor = s.shadowColor;
      ctx.shadowBlur = s.shadowBlur * k;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = s.shadowOffset * k;
    }
    if (s.outlineWidth > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeStyle = s.outlineColor;
      ctx.lineWidth = s.outlineWidth * 2 * k;
      ctx.strokeText(ln, ax, y);
      ctx.shadowColor = 'transparent';
    }
    if (active >= 0 && s.highlightColor) {
      // Wort für Wort zeichnen, aktives Wort hervorheben
      const words = ln.split(' ');
      const total = ctx.measureText(ln).width;
      let x = s.align === 'center' ? ax - total / 2 : s.align === 'left' ? ax : ax - total;
      const saveAlign = ctx.textAlign;
      ctx.textAlign = 'left';
      words.forEach((w, wi) => {
        const gi = lineStart[i] + wi;
        ctx.fillStyle = gi === active ? s.highlightColor! : s.color;
        ctx.fillText(w, x, y);
        x += ctx.measureText(w + ' ').width;
      });
      ctx.textAlign = saveAlign;
    } else {
      ctx.fillStyle = s.color;
      ctx.fillText(ln, ax, y);
    }
    ctx.shadowColor = 'transparent';
  });
  ctx.restore();
  return { cx: s.x, cy: s.y };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
