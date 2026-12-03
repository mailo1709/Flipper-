// Format jederzeit im Editor ändern (oben in der Leiste) – nicht schon beim Anlegen nötig
import { useEffect, useRef, useState } from 'react';
import { useProject } from '../../store/projectStore';
import { ASPECTS } from '../../types';
import { getAsset } from '../../engine/assets';
import { toast } from '../../store/uiStore';
import { formatLabel, ratioLabel, formatFromRatio } from './formatMath';
export { formatLabel, ratioLabel, formatFromRatio };

/** Format des ersten Videos/Bilds der Hauptspur (kurze Seite 1080 px, gerade Zahlen) */
export function formatOfFirstClip(): { w: number; h: number } | null {
  const d = useProject.getState().project?.data;
  const c = d?.clips.filter((x) => x.track === 'video').sort((a, b) => a.start - b.start).find((x) => { const a = getAsset(x.assetId); return a?.width && a?.height; });
  const a = c && getAsset(c.assetId);
  if (!a?.width || !a?.height) return null;
  let w = a.width, h = a.height;
  if (c?.crop) { w *= 1 - c.crop.l - c.crop.r; h *= 1 - c.crop.t - c.crop.b; }
  const k = 1080 / Math.min(w, h);
  const even = (v: number) => Math.max(2, Math.round((v * k) / 2) * 2);
  return { w: Math.min(3840, even(w)), h: Math.min(3840, even(h)) };
}

export function setFormat(w: number, h: number) {
  useProject.getState().commit((x) => { x.width = w; x.height = h; });
}

/** Alle Bilder/Videos ans Format anpassen: füllen (Ränder abschneiden) oder ganz zeigen (Balken) – ein Rückgängig-Schritt */
export function setFitAll(fit: 'cover' | 'contain') {
  useProject.getState().commit((d) => { for (const c of d.clips) if ((c.track === 'video' || c.track === 'overlay') && c.assetId && getAsset(c.assetId)?.kind !== 'audio') c.fit = fit; });
}

/** Formatauswahl (im Editor oben und im Export) */
export function FormatPicker({ onPicked }: { onPicked?: () => void }) {
  const w = useProject((s) => s.project?.data.width ?? 1080);
  const h = useProject((s) => s.project?.data.height ?? 1920);
  const [ra, setRa] = useState('2');
  const [rb, setRb] = useState('3');
  const pick = (nw: number, nh: number, label: string) => { setFormat(nw, nh); toast(`Format: ${label}`); onPicked?.(); };
  return (
    <div className="flex flex-col gap-1">
      <div className="text-[11px] text-slate-400 px-1 pb-1">Format jederzeit änderbar – auch erst am Ende. Deine Clips passen sich an.</div>
      {ASPECTS.map((a) => (
        <button key={a.id} className={`flex items-center gap-2 px-2 h-11 rounded-lg text-left text-sm ${a.w === w && a.h === h ? 'bg-accent text-ink-950 font-semibold' : 'bg-ink-700'}`} onClick={() => pick(a.w, a.h, a.label)} data-testid={`fmt-${a.id}`}>
          <span className="inline-block border-2 border-current rounded-[2px] shrink-0" style={{ width: a.w > a.h ? 22 : (22 * a.w) / a.h, height: a.h > a.w ? 22 : (22 * a.h) / a.w }} />
          <b className="w-12">{a.label}</b><span className="text-xs opacity-75 truncate">{a.hint}</span>
        </button>
      ))}
      <button className="flex items-center gap-2 px-2 h-11 rounded-lg text-left text-sm bg-ink-700" data-testid="fmt-auto"
        onClick={() => { const f = formatOfFirstClip(); if (!f) { toast('Zuerst ein Video oder Bild hinzufügen', 'error'); return; } pick(f.w, f.h, `wie das erste Video (${formatLabel(f.w, f.h)})`); }}>
        <span className="w-[22px] text-center shrink-0">🎞</span><b>Wie mein Video</b><span className="text-xs opacity-75 truncate">übernimmt das Format</span>
      </button>
      <div className="flex items-center gap-1.5 px-2 min-h-[44px] rounded-lg bg-ink-700 text-sm" data-testid="fmt-custom">
        <b className="shrink-0">Eigenes</b>
        <input className="field !w-12 !py-1 !px-1 text-center" inputMode="decimal" value={ra} onChange={(e) => setRa(e.target.value)} data-testid="fmt-custom-a" />
        <span>:</span>
        <input className="field !w-12 !py-1 !px-1 text-center" inputMode="decimal" value={rb} onChange={(e) => setRb(e.target.value)} data-testid="fmt-custom-b" />
        <button className="opt !min-h-[32px] !text-xs ml-auto" data-testid="fmt-custom-ok" onClick={() => {
          const f = formatFromRatio(parseFloat(ra.replace(',', '.')), parseFloat(rb.replace(',', '.')));
          if (!f) { toast('Bitte ein Verhältnis zwischen 1:4 und 4:1 eingeben', 'error'); return; }
          pick(f.w, f.h, ratioLabel(f.w, f.h));
        }}>OK</button>
      </div>
      <button className="flex items-center gap-2 px-2 h-10 rounded-lg text-left text-sm bg-ink-700" onClick={() => pick(h, w, formatLabel(h, w))} data-testid="fmt-rotate">
        <span className="w-[22px] text-center shrink-0">⇄</span><b>Hoch ⇄ Quer</b><span className="text-xs opacity-75">{formatLabel(w, h)} → {formatLabel(h, w)}</span>
      </button>
      <div className="text-[11px] text-slate-400 px-1 pt-1">Alle Clips im Bild:</div>
      <div className="grid grid-cols-2 gap-1">
        <button className="opt !min-h-[38px] !text-xs" onClick={() => { setFitAll('cover'); toast('Clips füllen das Bild (Ränder abgeschnitten) – einzeln verschiebbar'); }} data-testid="fmt-fill">Füllen</button>
        <button className="opt !min-h-[38px] !text-xs" onClick={() => { setFitAll('contain'); toast('Clips ganz sichtbar (mit Balken)'); }} data-testid="fmt-contain">Ganz zeigen</button>
      </div>
    </div>
  );
}

export default function FormatMenu() {
  const w = useProject((s) => s.project?.data.width ?? 1080);
  const h = useProject((s) => s.project?.data.height ?? 1920);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button className="h-9 px-2.5 rounded-lg bg-ink-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap" onClick={() => setOpen(!open)} data-testid="format-btn" aria-label="Format ändern">
        <span className="inline-block border-2 border-current rounded-[2px]" style={{ width: w > h ? 16 : (16 * w) / h, height: h > w ? 16 : (16 * h) / w }} />
        <span className="opacity-70 font-normal hidden sm:inline">Format</span> {formatLabel(w, h)} ▾
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-[70] w-72 max-h-[80vh] overflow-y-auto p-2 rounded-xl bg-ink-800 ring-1 ring-ink-600 shadow-2xl" data-testid="format-menu">
          <FormatPicker onPicked={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
