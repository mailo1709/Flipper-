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
export function drawText(ctx: CanvasRenderingContext2D, s: TextStyle, W: number, H: number, charsFrac = 1): { cx: number; cy: number } {
  const k = W / 1080;
  const size = s.size * k;
  ctx.save();
  ctx.font = `${s.italic ? 'italic ' : ''}${s.bold ? 'bold ' : ''}${size}px "${s.font}", sans-serif`;
  ctx.textBaseline = 'middle';
  let content = s.uppercase ? s.content.toUpperCase() : s.content;
  const lines = wrap(ctx, content, s.maxWidth * W);
  if (charsFrac < 1) {
    let n = Math.floor(content.replace(/\s+/g, ' ').length * charsFrac);
    for (let i = 0; i < lines.length; i++) {
      if (n >= lines[i].length) { n -= lines[i].length + 1; continue; }
      lines[i] = lines[i].slice(0, Math.max(0, n));
      lines.length = i + 1;
      break;
    }
  }
  const lh = size * 1.18;
  const blockH = lh * lines.length;
  const cx = s.x * W;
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
    ctx.fillStyle = s.color;
    ctx.fillText(ln, ax, y);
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
