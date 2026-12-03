// Zeichnen mit Apple Pencil (Druckstärke) oder Finger: direkt aufs aktuelle Bild → wird ein Sticker-Clip
import { useEffect, useRef, useState } from 'react';
import { useProject } from '../store/projectStore';
import { useUI, toast } from '../store/uiStore';
import { exportFrame } from '../store/editActions';
import { importFiles } from '../library/importer';
import { addAsset, updateClip } from '../store/actions';
import ColorField from './color/ColorPicker';
import { Icon } from '../ui/icons';
import { strokeWidth, type Brush, type Stroke } from '../library/drawCore';

const BRUSHES: { id: Brush; label: string }[] = [
  { id: 'pen', label: 'Stift' }, { id: 'marker', label: 'Marker' }, { id: 'neon', label: 'Neon' }, { id: 'eraser', label: 'Radierer' },
];

function paint(ctx: CanvasRenderingContext2D, s: Stroke) {
  if (s.pts.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = s.brush === 'eraser' ? 'destination-out' : 'source-over';
  ctx.globalAlpha = s.brush === 'marker' ? 0.45 : 1;
  ctx.strokeStyle = s.color; ctx.fillStyle = s.color;
  if (s.brush === 'neon') { ctx.shadowColor = s.color; ctx.shadowBlur = s.size * 1.5; }
  if (s.pts.length === 1) { const p = s.pts[0]; ctx.beginPath(); ctx.arc(p.x, p.y, strokeWidth(s, p.p) / 2, 0, Math.PI * 2); ctx.fill(); }
  // Abschnittsweise mit eigener Breite (Druck) – glatte Kurve über Mittelpunkte
  for (let i = 1; i < s.pts.length; i++) {
    const a = s.pts[i - 1], b = s.pts[i];
    ctx.lineWidth = strokeWidth(s, (a.p + b.p) / 2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}

export default function DrawModal({ onClose }: { onClose: () => void }) {
  const d = useProject((s) => s.project!.data);
  const k = Math.min(1, 1080 / Math.min(d.width, d.height));
  const W = Math.round(d.width * k), H = Math.round(d.height * k);
  const cv = useRef<HTMLCanvasElement>(null);
  const [bg, setBg] = useState<string | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const [brush, setBrush] = useState<Brush>('pen');
  const [color, setColor] = useState('#ffffff');
  const [size, setSize] = useState(14);
  const [pencil, setPencil] = useState(false); // Pencil benutzt → Finger/Handballen ignorieren
  const cur = useRef<Stroke | null>(null);
  const [busy, setBusy] = useState(false);

  // Aktuelles Bild als (nicht gespeicherte) Vorlage zum Nachzeichnen
  useEffect(() => { let url = ''; exportFrame().then((f) => { url = URL.createObjectURL(f); setBg(url); }).catch(() => {}); return () => { if (url) URL.revokeObjectURL(url); }; }, []);
  const redraw = (list: Stroke[]) => {
    const ctx = cv.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    for (const s of list) paint(ctx, s);
  };
  useEffect(() => { redraw(strokes); }, [strokes]); // eslint-disable-line

  const at = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    // Druck: Pencil liefert echte Werte, Maus/Finger meist 0 oder 0.5 → mittlere Stärke
    const p = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, p };
  };
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'pen' && !pencil) setPencil(true);
    if (pencil && e.pointerType === 'touch') return; // Handballen beim Zeichnen mit Pencil ignorieren
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    cur.current = { brush, color, size, pts: [at(e)] };
    redraw([...strokes, cur.current]);
  };
  const move = (e: React.PointerEvent) => {
    const s = cur.current;
    if (!s) return;
    // Pencil liefert zusätzliche Zwischenpunkte (coalesced) → feinere Linien
    const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [];
    if (evs.length) for (const ev of evs) s.pts.push(at({ ...e, clientX: ev.clientX, clientY: ev.clientY, pressure: ev.pressure, pointerType: e.pointerType } as any));
    else s.pts.push(at(e));
    const ctx = cv.current!.getContext('2d')!;
    paint(ctx, { ...s, pts: s.pts.slice(-Math.max(2, evs.length + 1)) });
  };
  const up = () => {
    const s = cur.current;
    cur.current = null;
    if (s) { setStrokes((x) => [...x, s]); setRedo([]); }
  };

  const save = async () => {
    if (!strokes.some((s) => s.brush !== 'eraser')) { toast('Zeichne zuerst etwas', 'error'); return; }
    setBusy(true);
    try {
      const blob = await new Promise<Blob>((res, rej) => cv.current!.toBlob((b) => (b ? res(b) : rej(new Error('Bild'))), 'image/png'));
      const [a] = await importFiles([new File([blob], `Zeichnung ${new Date().toLocaleTimeString('de-DE')}.png`, { type: 'image/png' })], 'overlay');
      if (!a) throw new Error('Zeichnung konnte nicht gespeichert werden');
      addAsset({ ...a, sub: 'zeichnung' }, { track: 'overlay' });
      const id = useProject.getState().selectedId;
      if (id) updateClip(id, { blend: 'normal', opacity: 1, fit: 'cover', transform: { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }, duration: 3 });
      toast('Zeichnung als Sticker eingefügt – mit ⭐ Meine kannst du sie animieren', 'ok');
      useUI.getState().setPanel(null);
      onClose();
    } catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(false);
  };

  // Rückgängig/Wiederholen mit ⌘Z / ⇧⌘Z (Magic Keyboard)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey) { if (redo.length) { setStrokes((x) => [...x, redo[redo.length - 1]]); setRedo((r) => r.slice(0, -1)); } }
      else if (strokes.length) { setRedo((r) => [...r, strokes[strokes.length - 1]]); setStrokes((x) => x.slice(0, -1)); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  return (
    <div className="fixed inset-0 z-[85] bg-ink-950 flex flex-col" data-testid="draw-modal" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center gap-2 px-2 h-12 shrink-0 border-b border-ink-700">
        <button className="h-10 px-3 rounded-lg text-sm text-slate-300" onClick={onClose} data-testid="draw-cancel">Abbrechen</button>
        <div className="flex-1 text-center text-sm font-semibold">Zeichnen{pencil ? ' · Pencil erkannt' : ''}</div>
        <button className="h-10 w-10 grid place-items-center rounded-lg bg-ink-800 disabled:opacity-30" disabled={!strokes.length} aria-label="Rückgängig" data-testid="draw-undo"
          onClick={() => { setRedo((r) => [...r, strokes[strokes.length - 1]]); setStrokes((x) => x.slice(0, -1)); }}>↶</button>
        <button className="h-10 w-10 grid place-items-center rounded-lg bg-ink-800 disabled:opacity-30" disabled={!redo.length} aria-label="Wiederholen"
          onClick={() => { setStrokes((x) => [...x, redo[redo.length - 1]]); setRedo((r) => r.slice(0, -1)); }}>↷</button>
        <button className="btn-primary !px-4 h-10" disabled={busy} onClick={save} data-testid="draw-done">Fertig</button>
      </div>
      <div className="flex-1 min-h-0 grid place-items-center p-2">
        <div className="relative h-full max-w-full" style={{ aspectRatio: `${W} / ${H}` }}>
          {bg && <img src={bg} className="absolute inset-0 w-full h-full object-cover opacity-40 pointer-events-none" draggable={false} />}
          <canvas ref={cv} width={W} height={H} className="absolute inset-0 w-full h-full touch-none rounded-md ring-1 ring-ink-600" data-testid="draw-canvas"
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        </div>
      </div>
      <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 border-t border-ink-700">
        <div className="flex gap-1.5">
          {BRUSHES.map((b) => <button key={b.id} className={brush === b.id ? 'opt-on !min-h-[40px]' : 'opt !min-h-[40px]'} onClick={() => setBrush(b.id)} data-testid={`brush-${b.id}`}>{b.label}</button>)}
        </div>
        <div className="w-24"><ColorField label="Stiftfarbe" alpha={false} value={color} onChange={(v) => setColor(v)} testid="draw-color" /></div>
        <label className="flex items-center gap-2 text-xs text-slate-400 flex-1 min-w-[160px]">
          <Icon id="clip-basic" size={16} /> Stärke
          <input type="range" min={2} max={60} step={1} value={size} onChange={(e) => setSize(+e.target.value)} data-testid="draw-size" />
          <span className="tabular-nums w-6">{size}</span>
        </label>
      </div>
    </div>
  );
}
