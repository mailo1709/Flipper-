// Farbrad: Punkt ziehen = Farbe verschieben, Regler darunter = Helligkeit, Doppeltippen = zurück
import { useRef } from 'react';
import type { Wheel } from '../../types';
import { useProject } from '../../store/projectStore';
import { wheelColor, ZERO_WHEEL } from '../../color/grade';

// conic-gradient beginnt oben und läuft im Uhrzeigersinn; Rot liegt bei uns rechts, Farben gegen den Uhrzeigersinn
const CONIC = `conic-gradient(${Array.from({ length: 13 }, (_, i) => `hsl(${(90 - i * 30 + 720) % 360} 85% 55%) ${i * 30}deg`).join(', ')})`;

export default function ColorWheel({ id, label, hint, value, onChange }: { id: string; label: string; hint: string; value?: Wheel; onChange: (w: Wheel, live: boolean) => void }) {
  const w = value ?? ZERO_WHEEL;
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const lastTap = useRef(0);
  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = 1 - ((e.clientY - r.top) / r.height) * 2;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    // Nahe der Mitte einrasten
    if (Math.hypot(x, y) < 0.04) { x = 0; y = 0; }
    return { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 };
  };
  const down = (e: React.PointerEvent) => {
    const now = Date.now();
    if (now - lastTap.current < 300) { onChange({ ...w, x: 0, y: 0 }, false); lastTap.current = 0; return; }
    lastTap.current = now;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    useProject.getState().beginGesture();
    drag.current = true;
    onChange({ ...w, ...at(e) }, true);
  };
  const move = (e: React.PointerEvent) => { if (drag.current) onChange({ ...w, ...at(e) }, true); };
  const up = () => { if (drag.current) { drag.current = false; useProject.getState().undoIfUnchanged(); } };
  const changed = w.x !== 0 || w.y !== 0 || w.l !== 0;
  return (
    <div className="flex flex-col items-center gap-1 min-w-0" data-testid={`wheel-${id}`}>
      <div className="flex items-center gap-1 text-xs font-semibold">
        {label}
        {changed && <button className="text-[10px] text-slate-400 px-1" onClick={() => onChange({ ...ZERO_WHEEL }, false)} data-testid={`wheel-${id}-reset`} aria-label={`${label} zurücksetzen`}>⟲</button>}
      </div>
      <div ref={ref} className="relative w-full max-w-[150px] aspect-square rounded-full touch-none select-none ring-1 ring-ink-600"
        style={{ background: `radial-gradient(circle, #8a8a8a 0%, rgba(138,138,138,0.55) 35%, rgba(138,138,138,0) 72%), ${CONIC}` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid={`wheel-${id}-pad`}>
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute left-1/2 top-[8%] bottom-[8%] w-px bg-black/20" />
          <div className="absolute top-1/2 left-[8%] right-[8%] h-px bg-black/20" />
        </div>
        <div className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow pointer-events-none"
          style={{ left: `${50 + w.x * 50}%`, top: `${50 - w.y * 50}%`, background: wheelColor(w) }} />
      </div>
      <input type="range" min={-1} max={1} step={0.01} value={w.l} className="w-full max-w-[150px]" aria-label={`${label} Helligkeit`} data-testid={`wheel-${id}-l`}
        onPointerDown={() => useProject.getState().beginGesture()} onPointerUp={() => useProject.getState().undoIfUnchanged()}
        onChange={(e) => onChange({ ...w, l: +e.target.value }, true)} onDoubleClick={() => onChange({ ...w, l: 0 }, false)} />
      <div className="text-[10px] text-slate-500 text-center leading-tight">{hint}{w.l ? ` · ${w.l > 0 ? '+' : ''}${Math.round(w.l * 100)}` : ''}</div>
    </div>
  );
}
