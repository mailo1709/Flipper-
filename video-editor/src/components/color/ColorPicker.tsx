// Farbwähler wie in Profi-Programmen: Farbring (Farbton) + Feld (Sättigung/Helligkeit) + Deckkraft,
// HEX/RGB-Eingabe, alt/neu, Pipette (ins Vorschaubild tippen), zuletzt benutzte Farben. Ändert live beim Ziehen.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useProject } from '../../store/projectStore';
import { useColor } from '../../color/colorStore';
import { parseColor, toHex, rgbToHsv, hsvToRgb, readableOn, recentColors, pushRecent, rgbToHslPct, hslPctToRgb, loadPalettes, savePalettes, addToPalette, removeFromPalette, colorFromText, type HSVA, type RGBA, type Palette } from '../../color/colorMath';
import { toast } from '../../store/uiStore';

const near = (a: RGBA, b: RGBA) => Math.abs(a.r - b.r) <= 2 && Math.abs(a.g - b.g) <= 2 && Math.abs(a.b - b.b) <= 2;
let clip: string | null = null; // interne Zwischenablage, falls die System-Zwischenablage gesperrt ist

const CHECKER = 'repeating-conic-gradient(#808080 0% 25%, #c0c0c0 0% 50%) 50% / 12px 12px';
const RING = 24; // Breite des Farbrings in px
const SIZE = 236; // Durchmesser des Rings

interface Props {
  value: string;
  /** live = während des Ziehens (ohne eigenen Rückgängig-Schritt) */
  onChange: (hex: string, live: boolean) => void;
  alpha?: boolean;
  label: string;
  testid?: string;
}

/** Farbfeld: zeigt die Farbe, öffnet beim Antippen den Farbwähler */
export default function ColorField({ value, onChange, alpha = true, label, testid }: Props) {
  const [open, setOpen] = useState(false);
  const c = parseColor(value) ?? { r: 0, g: 0, b: 0, a: 1 };
  return (
    <>
      <button className="w-full h-11 rounded-lg border border-ink-600 overflow-hidden relative flex items-center" style={{ background: CHECKER }}
        onClick={() => setOpen(true)} aria-label={`${label}: ${toHex(c)}`} data-testid={testid} data-color={toHex(c)}>
        <span className="absolute inset-0" style={{ background: `rgba(${c.r},${c.g},${c.b},${c.a})` }} />
        <span className="relative mx-auto text-[11px] font-mono font-semibold px-1.5 rounded" style={{ color: readableOn(c), background: readableOn(c) === '#000000' ? '#ffffff99' : '#00000066' }}>{toHex(c, alpha).toUpperCase()}</span>
      </button>
      {open && <ColorPicker value={value} onChange={onChange} alpha={alpha} label={label} onClose={() => setOpen(false)} />}
    </>
  );
}

function ColorPicker({ value, onChange, alpha, label, onClose }: Props & { onClose: () => void }) {
  const initial = useRef(parseColor(value) ?? { r: 255, g: 255, b: 255, a: 1 });
  const [hsv, setHsv] = useState<HSVA>(() => rgbToHsv(initial.current));
  const [recent, setRecent] = useState(recentColors);
  const [pals, setPals] = useState<Palette[]>(loadPalettes);
  const [pi, setPi] = useState(0);
  const [hslMem, setHslMem] = useState<{ v: [number, number, number] } | null>(null);
  const [hidden, setHidden] = useState(false); // während der Pipette ausgeblendet
  const rgb = hsvToRgb(hsv);
  const hex = toHex(rgb, alpha);
  const [hexText, setHexText] = useState(hex.toUpperCase());
  useEffect(() => { setHexText(hex.toUpperCase()); }, [hex]);

  const emit = (n: HSVA, live: boolean) => {
    setHsv(n);
    onChange(toHex(hsvToRgb(alpha ? n : { ...n, a: 1 }), alpha), live);
  };
  const setRgb = (c: RGBA, live = false) => { const n = rgbToHsv(c); if (n.s === 0 || n.v === 0) n.h = hsv.h; emit(n, live); };
  const remember = () => setRecent(pushRecent(toHex(hsvToRgb(hsv), alpha)));

  // ── Ziehen im Ring / Feld / Deckkraft-Regler ──
  const area = useRef<HTMLDivElement>(null);
  const mode = useRef<null | 'ring' | 'sv'>(null);
  // Inneres Feld: Quadrat, das in den freien Kreis innerhalb des Rings passt (halbe Kantenlänge)
  const half = Math.floor((SIZE / 2 - RING - 4) / Math.SQRT2);
  const fromPointer = (e: React.PointerEvent, m: 'ring' | 'sv') => {
    const r = area.current!.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    if (m === 'ring') {
      const h = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      // Grau/Weiß/Schwarz hat keinen Farbton → beim Drehen am Ring gleich eine kräftige Farbe zeigen
      if (hsv.s < 0.05 || hsv.v < 0.05) return { ...hsv, h, s: 1, v: Math.max(hsv.v, 0.85) };
      return { ...hsv, h };
    }
    const s = Math.min(1, Math.max(0, (x + half) / (2 * half)));
    const v = Math.min(1, Math.max(0, 1 - (y + half) / (2 * half)));
    return { ...hsv, s, v };
  };
  const down = (e: React.PointerEvent) => {
    const r = area.current!.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    const d = Math.hypot(x, y);
    const m: 'ring' | 'sv' | null = d >= SIZE / 2 - RING - 4 && d <= SIZE / 2 + 4 ? 'ring' : Math.abs(x) <= half + 6 && Math.abs(y) <= half + 6 ? 'sv' : null;
    if (!m) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    useProject.getState().beginGesture();
    mode.current = m;
    emit(fromPointer(e, m), true);
  };
  const move = (e: React.PointerEvent) => { if (mode.current) emit(fromPointer(e, mode.current), true); };
  const up = () => { if (mode.current) { mode.current = null; useProject.getState().undoIfUnchanged(); remember(); } };

  const alphaRef = useRef<HTMLDivElement>(null);
  const aDrag = useRef(false);
  const aAt = (e: React.PointerEvent) => { const r = alphaRef.current!.getBoundingClientRect(); return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100) / 100; };

  const pipette = () => {
    setHidden(true);
    useColor.getState().set({
      pickRaw: false,
      picking: ([r, g, b]) => {
        useColor.getState().set({ picking: null });
        setRgb({ r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255), a: hsv.a });
        setHidden(false);
      },
    });
  };
  const close = () => { useColor.getState().set({ picking: null }); remember(); onClose(); };
  useEffect(() => () => { if (useColor.getState().picking) useColor.getState().set({ picking: null }); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); hidden ? (useColor.getState().set({ picking: null }), setHidden(false)) : close(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  const pure = hsvToRgb({ h: hsv.h, s: 1, v: 1, a: 1 });
  const old = initial.current;
  const num = (v: number, max: number, set: (n: number) => void, tid: string, lab: string) => (
    <label className="flex flex-col items-center gap-0.5 text-[10px] text-slate-400 min-w-0">
      {lab}
      <input className="field !px-1 !py-1.5 text-center tabular-nums !text-sm" inputMode="numeric" value={Math.round(v)} data-testid={tid}
        onChange={(e) => { const n = parseFloat(e.target.value); if (!isNaN(n)) set(Math.min(max, Math.max(0, n))); }} />
    </label>
  );

  if (hidden) {
    return createPortal(
      <div className="fixed left-1/2 -translate-x-1/2 bottom-6 z-[90] flex items-center gap-2 px-3 py-2 rounded-xl bg-ink-800 border border-ink-600 shadow-2xl" data-testid="cp-picking">
        <span className="text-sm">💧 Tippe ins Vorschaubild</span>
        <button className="opt !min-h-[36px]" onClick={() => { useColor.getState().set({ picking: null }); setHidden(false); }}>Abbrechen</button>
      </div>, document.body);
  }

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/50" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="w-full sm:w-[340px] max-h-[92dvh] overflow-y-auto scroll-thin rounded-t-2xl sm:rounded-2xl bg-ink-800 border border-ink-600 shadow-2xl p-3 flex flex-col gap-3"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }} data-testid="cp-panel" role="dialog" aria-label={`Farbe wählen: ${label}`}>
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">{label}</div>
          <button className="btn-primary !px-4 h-9" onClick={close} data-testid="cp-done">Fertig</button>
        </div>

        {/* Farbring + Sättigung/Helligkeit */}
        <div ref={area} className="relative self-center touch-none select-none" style={{ width: SIZE, height: SIZE }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="cp-area">
          <div className="absolute inset-0 rounded-full" data-testid="cp-ring"
            style={{
              background: 'conic-gradient(from 90deg, hsl(0 100% 50%), hsl(60 100% 50%), hsl(120 100% 50%), hsl(180 100% 50%), hsl(240 100% 50%), hsl(300 100% 50%), hsl(360 100% 50%))',
              WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - ${RING}px), #000 calc(100% - ${RING - 1}px))`,
              mask: `radial-gradient(farthest-side, transparent calc(100% - ${RING}px), #000 calc(100% - ${RING - 1}px))`,
            }} />
          {/* Markierung auf dem Ring */}
          <div className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white shadow pointer-events-none"
            style={{ left: SIZE / 2 + Math.cos((hsv.h * Math.PI) / 180) * (SIZE / 2 - RING / 2), top: SIZE / 2 + Math.sin((hsv.h * Math.PI) / 180) * (SIZE / 2 - RING / 2), background: `rgb(${pure.r},${pure.g},${pure.b})` }} />
          <div className="absolute rounded-md overflow-hidden" data-testid="cp-sv"
            style={{ left: SIZE / 2 - half, top: SIZE / 2 - half, width: 2 * half, height: 2 * half, background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, rgb(${pure.r},${pure.g},${pure.b}))` }}>
            <div className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white pointer-events-none" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, boxShadow: '0 0 0 1px #000' }} />
          </div>
        </div>

        {alpha && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 w-16 shrink-0">Deckkraft</span>
            <div ref={alphaRef} className="relative flex-1 h-7 rounded-full touch-none" style={{ background: CHECKER }} data-testid="cp-alpha"
              onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); useProject.getState().beginGesture(); aDrag.current = true; emit({ ...hsv, a: aAt(e) }, true); }}
              onPointerMove={(e) => { if (aDrag.current) emit({ ...hsv, a: aAt(e) }, true); }}
              onPointerUp={() => { if (aDrag.current) { aDrag.current = false; useProject.getState().undoIfUnchanged(); remember(); } }}>
              <div className="absolute inset-0 rounded-full" style={{ background: `linear-gradient(to right, rgba(${rgb.r},${rgb.g},${rgb.b},0), rgb(${rgb.r},${rgb.g},${rgb.b}))` }} />
              <div className="absolute top-1/2 w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white pointer-events-none" style={{ left: `${hsv.a * 100}%`, boxShadow: '0 0 0 1px #000' }} />
            </div>
            <span className="text-xs tabular-nums w-10 text-right">{Math.round(hsv.a * 100)}%</span>
          </div>
        )}

        {/* Alt / Neu */}
        <div className="flex items-stretch gap-2">
          <div className="flex flex-1 h-12 rounded-lg overflow-hidden border border-ink-600" style={{ background: CHECKER }}>
            <button className="flex-1 text-[10px] font-semibold" style={{ background: `rgba(${old.r},${old.g},${old.b},${old.a})`, color: readableOn(old) }}
              onClick={() => setRgb(old)} title="Zurück zur alten Farbe" data-testid="cp-old">Alt</button>
            <div className="flex-1 grid place-items-center text-[10px] font-semibold" style={{ background: `rgba(${rgb.r},${rgb.g},${rgb.b},${rgb.a})`, color: readableOn(rgb) }} data-testid="cp-new">Neu</div>
          </div>
          <button className="opt !min-h-[48px]" onClick={pipette} data-testid="cp-eyedrop" title="Farbe aus dem Vorschaubild aufnehmen">💧 Pipette</button>
        </div>

        {/* HEX + RGB(A) */}
        <div className={`grid gap-1.5 ${alpha ? 'grid-cols-[1.6fr_1fr_1fr_1fr_1fr]' : 'grid-cols-[1.6fr_1fr_1fr_1fr]'}`}>
          <label className="flex flex-col items-center gap-0.5 text-[10px] text-slate-400 min-w-0">
            HEX
            <input className="field !px-1.5 !py-1.5 font-mono uppercase !text-sm" value={hexText} maxLength={9} data-testid="cp-hex" spellCheck={false}
              onChange={(e) => { setHexText(e.target.value); const c = parseColor(e.target.value); const len = e.target.value.replace('#', '').length; if (c && (len === 6 || len === 8)) setRgb(alpha ? c : { ...c, a: 1 }); }}
              onBlur={() => setHexText(hex.toUpperCase())} />
          </label>
          {num(rgb.r, 255, (n) => setRgb({ ...rgb, r: n }), 'cp-r', 'R')}
          {num(rgb.g, 255, (n) => setRgb({ ...rgb, g: n }), 'cp-g', 'G')}
          {num(rgb.b, 255, (n) => setRgb({ ...rgb, b: n }), 'cp-b', 'B')}
          {alpha && num(hsv.a * 100, 100, (n) => emit({ ...hsv, a: n / 100 }, false), 'cp-a', 'A %')}
        </div>

        {/* HSL */}
        {(() => {
          // Bei Grau/Weiß/Schwarz gehen Farbton und Sättigung rechnerisch verloren – die zuletzt getippten Werte bleiben stehen.
          const [hh, ss, ll] = hslMem && near(hslPctToRgb(...hslMem.v), rgb) ? hslMem.v : rgbToHslPct(rgb);
          const setHsl = (h: number, s2: number, l: number) => { const c = hslPctToRgb(h, s2, l, rgb.a); setHslMem({ v: [h, s2, l] }); setRgb(c); };
          return (
            <div className="grid grid-cols-3 gap-1.5" data-testid="cp-hsl">
              {num(hh, 360, (n) => setHsl(n, ss, ll), 'cp-h', 'H °')}
              {num(ss, 100, (n) => setHsl(hh, n, ll), 'cp-s', 'S %')}
              {num(ll, 100, (n) => setHsl(hh, ss, n), 'cp-l', 'L %')}
            </div>
          ); })()}

        {/* Kopieren / Einfügen */}
        <div className="flex gap-1.5">
          <button className="opt flex-1 !min-h-[36px] !text-xs" data-testid="cp-copy" onClick={async () => {
            clip = hex; try { await navigator.clipboard.writeText(hex.toUpperCase()); } catch { /* nur intern */ }
            toast(`${hex.toUpperCase()} kopiert`, 'ok');
          }}>⎘ Farbe kopieren</button>
          <button className="opt flex-1 !min-h-[36px] !text-xs" data-testid="cp-paste" onClick={async () => {
            let t = clip ?? '';
            try { const sys = await navigator.clipboard.readText(); if (sys && colorFromText(sys)) t = sys; } catch { /* gesperrt → intern */ }
            const c = colorFromText(t);
            if (c) setRgb(alpha ? c : { ...c, a: 1 }); else toast('Keine Farbe in der Zwischenablage (#hex, rgb(…) oder hsl(…))', 'error');
          }}>📋 Einfügen</button>
        </div>

        {/* Zuletzt benutzt */}
        <div className="flex flex-col gap-1">
          <div className="text-[11px] text-slate-400">Zuletzt benutzt</div>
          <div className="flex flex-wrap gap-1.5" data-testid="cp-recent">
            {recent.length === 0 && <span className="text-[11px] text-slate-500">Noch keine – gewählte Farben erscheinen hier.</span>}
            {recent.map((h) => {
              const c = parseColor(h)!;
              return (
                <button key={h} className="w-8 h-8 rounded-md border border-ink-500 overflow-hidden relative" style={{ background: CHECKER }} title={h.toUpperCase()}
                  onClick={() => setRgb(alpha ? c : { ...c, a: 1 })} data-testid="cp-recent-color" data-color={h}>
                  <span className="absolute inset-0" style={{ background: `rgba(${c.r},${c.g},${c.b},${c.a})` }} />
                </button>
              );
            })}
          </div>
        </div>
        {/* Eigene Paletten */}
        <div className="flex flex-col gap-1.5" data-testid="cp-palettes">
          <div className="flex items-center gap-1.5">
            <select className="field !py-1 !text-xs flex-1 min-w-0" value={pi} onChange={(e) => setPi(+e.target.value)} data-testid="cp-pal-select">
              {pals.map((p, i) => <option key={i} value={i}>{p.name} ({p.colors.length})</option>)}
            </select>
            <button className="opt !min-h-[32px] !text-xs" title="Neue Palette" data-testid="cp-pal-new" onClick={() => {
              const name = prompt('Name der neuen Palette', `Palette ${pals.length + 1}`)?.trim();
              if (!name) return;
              const n = savePalettes([...pals, { name, colors: [] }]); setPals(n); setPi(n.length - 1);
            }}>＋ Palette</button>
            {pals.length > 1 && <button className="opt !min-h-[32px] !text-xs" title="Palette löschen" data-testid="cp-pal-del" onClick={() => {
              if (!confirm(`Palette „${pals[pi].name}“ löschen?`)) return;
              const n = savePalettes(pals.filter((_, i) => i !== pi)); setPals(n); setPi(0);
            }}>🗑</button>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(pals[pi]?.colors ?? []).map((h) => {
              const c = parseColor(h)!;
              return (
                <span key={h} className="relative group">
                  <button className="w-8 h-8 rounded-md border border-ink-500 overflow-hidden relative" style={{ background: CHECKER }} title={h.toUpperCase()}
                    onClick={() => setRgb(alpha ? c : { ...c, a: 1 })} data-testid="cp-pal-color" data-color={h}>
                    <span className="absolute inset-0" style={{ background: `rgba(${c.r},${c.g},${c.b},${c.a})` }} />
                  </button>
                  <button className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-ink-950 text-[9px] leading-none text-slate-300 ring-1 ring-ink-600" aria-label="Aus Palette entfernen"
                    onClick={() => setPals(savePalettes(removeFromPalette(pals, pi, h)))}>✕</button>
                </span>
              );
            })}
            <button className="w-8 h-8 rounded-md border border-dashed border-ink-500 text-slate-300" title="Aktuelle Farbe in die Palette" data-testid="cp-pal-add"
              onClick={() => setPals(savePalettes(addToPalette(pals, pi, hex)))}>＋</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
