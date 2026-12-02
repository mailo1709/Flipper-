// Kurven: Tippen = Punkt setzen, Ziehen = verschieben, aus dem Feld ziehen oder doppelt tippen = löschen
import { useRef, useState } from 'react';
import type { CurvePt } from '../../types';
import { useProject } from '../../store/projectStore';
import { curveFn, sortCurve, DEFAULT_CURVE } from '../../color/grade';

export type CurveCh = 'm' | 'r' | 'g' | 'b';
const CH: { id: CurveCh; label: string; color: string }[] = [
  { id: 'm', label: 'Alle', color: '#e2e8f0' }, { id: 'r', label: 'Rot', color: '#f87171' },
  { id: 'g', label: 'Grün', color: '#4ade80' }, { id: 'b', label: 'Blau', color: '#60a5fa' },
];
export const CURVE_PRESETS: { id: string; label: string; pts: CurvePt[] }[] = [
  { id: 's', label: 'Mehr Kontrast', pts: [[0, 0], [0.25, 0.18], [0.75, 0.84], [1, 1]] },
  { id: 'soft', label: 'Weicher', pts: [[0, 0.04], [0.25, 0.3], [0.75, 0.72], [1, 0.97]] },
  { id: 'matt', label: 'Matt', pts: [[0, 0.1], [0.3, 0.3], [1, 0.95]] },
  { id: 'hell', label: 'Aufhellen', pts: [[0, 0], [0.45, 0.58], [1, 1]] },
  { id: 'dunkel', label: 'Abdunkeln', pts: [[0, 0], [0.55, 0.42], [1, 1]] },
];

export default function CurveEditor({ curves, onChange }: { curves?: Partial<Record<CurveCh, CurvePt[]>>; onChange: (ch: CurveCh, pts: CurvePt[] | undefined, live: boolean) => void }) {
  const [ch, setCh] = useState<CurveCh>('m');
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; out: boolean } | null>(null);
  const lastTap = useRef<{ t: number; i: number }>({ t: 0, i: -1 });
  const pts = sortCurve(curves?.[ch]?.length ? curves[ch]! : DEFAULT_CURVE);
  const f = curveFn(pts);
  const path = Array.from({ length: 65 }, (_, i) => { const x = i / 64; return `${i ? 'L' : 'M'}${(x * 100).toFixed(2)},${((1 - f(x)) * 100).toFixed(2)}`; }).join(' ');
  const color = CH.find((c) => c.id === ch)!.color;

  const pos = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height;
    return { x, y, out: x < -0.08 || x > 1.08 || y < -0.08 || y > 1.08 };
  };
  const clampPt = (i: number, x: number, y: number, list: CurvePt[]): CurvePt => {
    const cy = Math.max(0, Math.min(1, y));
    if (i === 0) return [0, cy];
    if (i === list.length - 1) return [1, cy];
    const lo = list[i - 1][0] + 0.01, hi = list[i + 1][0] - 0.01;
    return [Math.max(lo, Math.min(hi, x)), cy];
  };
  const down = (e: React.PointerEvent) => {
    const p = pos(e);
    const r = svg.current!.getBoundingClientRect();
    const tol = 22 / r.width;
    let i = pts.findIndex(([x, y]) => Math.hypot(x - p.x, (y - p.y) * (r.height / r.width)) < tol);
    const now = Date.now();
    if (i > 0 && i < pts.length - 1 && lastTap.current.i === i && now - lastTap.current.t < 320) {
      onChange(ch, pts.filter((_, k) => k !== i), false);
      lastTap.current = { t: 0, i: -1 };
      return;
    }
    lastTap.current = { t: now, i };
    useProject.getState().beginGesture();
    let list = pts;
    if (i < 0) {
      if (pts.length >= 12) return;
      list = sortCurve([...pts, [p.x, f(p.x)]]);
      i = list.findIndex(([x]) => Math.abs(x - Math.max(0, Math.min(1, p.x))) < 1e-4);
      if (i < 0) return;
      list = list.map((q, k) => (k === i ? clampPt(k, p.x, p.y, list) : q));
      onChange(ch, list, true);
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { i, out: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = pos(e);
    const inner = d.i > 0 && d.i < pts.length - 1;
    d.out = inner && p.out;
    onChange(ch, pts.map((q, k) => (k === d.i ? clampPt(k, p.x, p.y, pts) : q)), true);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.out) onChange(ch, pts.filter((_, k) => k !== d.i), true);
    useProject.getState().undoIfUnchanged();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5">
        {CH.map((c) => (
          <button key={c.id} className={ch === c.id ? 'opt-on !min-h-[36px]' : 'opt !min-h-[36px]'} onClick={() => setCh(c.id)} data-testid={`curve-ch-${c.id}`}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />{c.label}
          </button>
        ))}
      </div>
      <svg ref={svg} viewBox="-2 -2 104 104" className="w-full max-w-[320px] aspect-square self-center bg-ink-900 rounded-lg touch-none select-none" data-testid="curve-svg"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {[25, 50, 75].map((v) => <g key={v}><line x1={v} y1={0} x2={v} y2={100} stroke="#334155" strokeWidth={0.4} /><line x1={0} y1={v} x2={100} y2={v} stroke="#334155" strokeWidth={0.4} /></g>)}
        <line x1={0} y1={100} x2={100} y2={0} stroke="#475569" strokeWidth={0.4} strokeDasharray="2 2" />
        <rect x={0} y={0} width={100} height={100} fill="none" stroke="#475569" strokeWidth={0.5} />
        <path d={path} fill="none" stroke={color} strokeWidth={1.4} />
        {pts.map(([x, y], i) => <circle key={i} cx={x * 100} cy={(1 - y) * 100} r={2.6} fill={color} stroke="#0f172a" strokeWidth={0.8} data-testid="curve-pt" />)}
      </svg>
      <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
        {CURVE_PRESETS.map((p) => <button key={p.id} className="opt !min-h-[36px] !text-xs" onClick={() => onChange(ch, p.pts, false)} data-testid={`curve-preset-${p.id}`}>{p.label}</button>)}
        <button className="opt !min-h-[36px] !text-xs" onClick={() => onChange(ch, undefined, false)} data-testid="curve-reset">⟲ Gerade</button>
      </div>
      <p className="text-[11px] text-slate-500">Tippen setzt einen Punkt. Nach oben = heller, nach unten = dunkler. Doppelt tippen oder aus dem Feld ziehen löscht ihn.</p>
    </div>
  );
}
