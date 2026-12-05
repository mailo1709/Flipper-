// Griffe für den Bereich (Power Window) direkt in der Vorschau: Mitte verschieben, Größe ziehen, Punkte der freien Form
import { useRef } from 'react';
import type { Clip, GradeWindow } from '../../types';
import { useProject } from '../../store/projectStore';
import { setGrade } from '../../color/colorActions';
import { windowAt } from '../../color/grade';

type Drag = { kind: 'center' | 'size' | 'pt'; i?: number; px: number; py: number; orig: GradeWindow };

export default function WindowOverlay({ c, W, H }: { c: Clip; W: number; H: number }) {
  const time = useProject((s) => s.time);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const stored = c.grade?.window;
  if (!stored) return null;
  const w = windowAt(stored, time - c.start);
  const cx = w.x * W, cy = w.y * H, a = (w.rot * Math.PI) / 180;
  const toScreen = (lx: number, ly: number) => [cx + lx * Math.cos(a) - ly * Math.sin(a), cy + lx * Math.sin(a) + ly * Math.cos(a)];
  const toLocal = (sx: number, sy: number) => { const dx = sx - cx, dy = sy - cy; return [dx * Math.cos(-a) - dy * Math.sin(-a), dx * Math.sin(-a) + dy * Math.cos(-a)]; };
  const pos = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (kind: Drag['kind'], i?: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    const [px, py] = pos(e);
    useProject.getState().beginGesture();
    drag.current = { kind, i, px, py, orig: JSON.parse(JSON.stringify(stored)) };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [px, py] = pos(e);
    const o = d.orig;
    let n: GradeWindow;
    if (d.kind === 'center') {
      const dx = (px - d.px) / W, dy = (py - d.py) / H;
      n = { ...o, x: o.x + dx, y: o.y + dy, path: o.path?.map((p) => ({ ...p, x: +(p.x + dx).toFixed(4), y: +(p.y + dy).toFixed(4) })) };
    } else if (d.kind === 'size') {
      const [lx, ly] = toLocal(px, py);
      n = o.shape === 'linear' ? { ...o, h: Math.max(0.02, Math.min(2, (2 * Math.abs(ly)) / H)) }
        : { ...o, w: Math.max(0.03, Math.min(2, (2 * Math.abs(lx)) / W)), h: Math.max(0.03, Math.min(2, (2 * Math.abs(ly)) / H)) };
    } else {
      const [lx, ly] = toLocal(px, py);
      n = { ...o, pts: (o.pts ?? []).map((p, k) => (k === d.i ? [+(lx / W).toFixed(4), +(ly / H).toFixed(4)] : p)) as [number, number][] };
    }
    setGrade(c.id, { window: n }, true);
  };
  const up = () => { if (drag.current) { drag.current = null; useProject.getState().undoIfUnchanged(); } };
  const stroke = { fill: 'none', stroke: 'white', strokeWidth: 1.5, strokeDasharray: '5 4', vectorEffect: 'non-scaling-stroke' as const };
  const rotT = `rotate(${w.rot} ${cx} ${cy})`;
  const [sx, sy] = w.shape === 'linear' ? toScreen(0, (w.h * H) / 2) : toScreen((w.w * W) / 2, (w.h * H) / 2);
  const handle = 'pointer-events-auto cursor-move touch-none';
  return (
    <svg ref={svg} className="absolute inset-0 w-full h-full pointer-events-none" width={W} height={H} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="win-overlay">
      <g style={{ filter: 'drop-shadow(0 0 1px rgba(0,0,0,.9))' }}>
        {w.shape === 'circle' && <ellipse cx={cx} cy={cy} rx={(w.w * W) / 2} ry={(w.h * H) / 2} transform={rotT} {...stroke} />}
        {w.shape === 'rect' && <rect x={cx - (w.w * W) / 2} y={cy - (w.h * H) / 2} width={w.w * W} height={w.h * H} transform={rotT} {...stroke} />}
        {w.shape === 'linear' && (
          <g transform={rotT}>
            {[-1, 0, 1].map((k) => <line key={k} x1={cx - W * 2} x2={cx + W * 2} y1={cy + (k * w.h * H) / 2} y2={cy + (k * w.h * H) / 2} {...stroke} strokeDasharray={k ? '5 4' : undefined} />)}
          </g>
        )}
        {w.shape === 'free' && <polygon points={(w.pts ?? []).map(([x, y]) => toScreen(x * W, y * H).join(',')).join(' ')} {...stroke} />}
      </g>
      <circle cx={cx} cy={cy} r={12} fill="rgba(255,255,255,.85)" stroke="#000" className={handle} onPointerDown={down('center')} onPointerMove={move} onPointerUp={up} data-testid="win-center" />
      {w.shape !== 'free' && <rect x={sx - 9} y={sy - 9} width={18} height={18} rx={3} fill="#38bdf8" stroke="#000" className={handle} onPointerDown={down('size')} onPointerMove={move} onPointerUp={up} data-testid="win-size" />}
      {w.shape === 'free' && (w.pts ?? []).map(([x, y], i) => { const [px, py] = toScreen(x * W, y * H); return <circle key={i} cx={px} cy={py} r={9} fill="#38bdf8" stroke="#000" className={handle} onPointerDown={down('pt', i)} onPointerMove={move} onPointerUp={up} data-testid="win-pt" />; })}
      {w.path?.length ? <text x={8} y={H - 10} fill="white" fontSize="11" style={{ paintOrder: 'stroke', stroke: 'black', strokeWidth: 3 }}>🎯 folgt dem Objekt</text> : null}
    </svg>
  );
}
