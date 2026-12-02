// Messanzeigen der Farbseite: zeigen, wie hell/bunt das aktuelle Vorschaubild ist
import { useEffect, useRef, useState } from 'react';
import { onScopeFrame, useColor, type ScopeKind } from '../../color/colorStore';
import { scopeImage, exposureInfo } from '../../color/scopes';
import { requestStill } from '../../engine/player';

const KINDS: { id: ScopeKind; label: string; help: string }[] = [
  { id: 'wave', label: 'Wellenform', help: 'Oben = hell, unten = dunkel. Von links nach rechts wie im Bild. Stößt es oben/unten an, gehen Details verloren.' },
  { id: 'parade', label: 'RGB', help: 'Rot, Grün und Blau nebeneinander. Sind die drei gleich hoch, ist Weiß wirklich weiß.' },
  { id: 'vector', label: 'Farbkreis', help: 'Je weiter vom Mittelpunkt, desto bunter. Die Linie zeigt, wo Hauttöne liegen sollten.' },
  { id: 'hist', label: 'Histogramm', help: 'Links = dunkle Pixel, rechts = helle Pixel. Ein Berg ganz am Rand heißt: zu dunkel bzw. zu hell.' },
];

// Lage der Grundfarben im Farbkreis (gleiche Formel wie in scopes.ts)
const target = (r: number, g: number, b: number) => ({ x: 0.5 + (-0.1146 * r - 0.3854 * g + 0.5 * b) * 0.9, y: 0.5 - (0.5 * r - 0.4542 * g - 0.0458 * b) * 0.9 });
const TARGETS: [string, number, number, number][] = [['R', 0.75, 0, 0], ['Gb', 0.75, 0.75, 0], ['G', 0, 0.75, 0], ['C', 0, 0.75, 0.75], ['B', 0, 0, 0.75], ['M', 0.75, 0, 0.75]];
const SKIN = target(0.85, 0.6, 0.45);

export default function Scopes({ big = false }: { big?: boolean }) {
  const kind = useColor((s) => s.scope);
  const cv = useRef<HTMLCanvasElement>(null);
  const [info, setInfo] = useState<{ mean: number; dark: number; bright: number } | null>(null);
  const W = big ? 320 : 256, H = kind === 'vector' ? W : big ? 200 : 150;

  useEffect(() => {
    let n = 0;
    const off = onScopeFrame(({ px, w, h }) => {
      const c = cv.current;
      if (!c) return;
      const ctx = c.getContext('2d')!;
      const img = new ImageData(scopeImage(kind, px, w, h, W, H), W, H);
      ctx.putImageData(img, 0, 0);
      ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.fillStyle = 'rgba(148,163,184,0.7)'; ctx.lineWidth = 1; ctx.font = '9px system-ui';
      if (kind === 'wave' || kind === 'parade') {
        for (const v of [0, 25, 50, 75, 100]) { const y = Math.round((1 - v / 100) * (H - 1)) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.fillText(String(v), 2, Math.min(H - 2, Math.max(9, y - 2))); }
        if (kind === 'parade') for (const k of [1, 2]) { const x = Math.round((W / 3) * k) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      } else if (kind === 'vector') {
        const S = Math.min(W, H), ox = (W - S) / 2, oy = (H - S) / 2;
        ctx.beginPath(); ctx.arc(ox + S / 2, oy + S / 2, S * 0.45, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox + S / 2, oy); ctx.lineTo(ox + S / 2, oy + S); ctx.moveTo(ox, oy + S / 2); ctx.lineTo(ox + S, oy + S / 2); ctx.stroke();
        for (const [l, r, g, b] of TARGETS) { const p = target(r, g, b); ctx.strokeRect(ox + p.x * S - 4, oy + p.y * S - 4, 8, 8); ctx.fillText(l, ox + p.x * S + 6, oy + p.y * S + 3); }
        ctx.strokeStyle = 'rgba(251,191,36,0.6)';
        ctx.beginPath(); ctx.moveTo(ox + S / 2, oy + S / 2); ctx.lineTo(ox + S / 2 + (SKIN.x - 0.5) * S * 3, oy + S / 2 + (SKIN.y - 0.5) * S * 3); ctx.stroke();
      }
      if (n++ % 3 === 0) setInfo(exposureInfo(px));
    });
    requestStill();
    return off;
  }, [kind, W, H]);

  const k = KINDS.find((x) => x.id === kind)!;
  const hint = !info ? 'Warte auf Bild …'
    : info.dark > 0.08 ? `⚠︎ ${Math.round(info.dark * 100)} % des Bildes sind fast schwarz – Tiefen etwas anheben.`
    : info.bright > 0.08 ? `⚠︎ ${Math.round(info.bright * 100)} % sind fast weiß – Lichter etwas absenken.`
    : info.mean < 0.25 ? 'Eher dunkles Bild.' : info.mean > 0.7 ? 'Eher helles Bild.' : '✓ Helligkeit im guten Bereich.';
  return (
    <div className="flex flex-col gap-1.5" data-testid="scopes">
      <div className="flex gap-1 overflow-x-auto scroll-thin pb-0.5">
        {KINDS.map((x) => <button key={x.id} className={kind === x.id ? 'opt-on !min-h-[34px] !text-xs !px-2' : 'opt !min-h-[34px] !text-xs !px-2'} onClick={() => useColor.getState().set({ scope: x.id })} data-testid={`scope-${x.id}`}>{x.label}</button>)}
      </div>
      <canvas ref={cv} width={W} height={H} className="w-full rounded-md bg-black" style={{ aspectRatio: `${W} / ${H}`, maxWidth: kind === 'vector' ? 260 : undefined, alignSelf: 'center' }} data-testid="scope-canvas" />
      <div className="text-[11px] text-slate-300" data-testid="scope-hint">{hint}</div>
      <div className="text-[10px] text-slate-500">{k.help}</div>
    </div>
  );
}
