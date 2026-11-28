import { useEffect, useRef, useState } from 'react';
import { Renderer } from '../engine/renderer';
import { attachRenderer, togglePlay, requestStill } from '../engine/player';
import { useProject, projectDuration } from '../store/projectStore';
import { updateText } from '../store/actions';
import { fmtTime } from './format';

const PREVIEW_W = 720;
const PREVIEW_H = 1280;

export default function Preview() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 270, h: 480 });
  const [err, setErr] = useState<string | null>(null);
  const playing = useProject((s) => s.playing);
  const time = useProject((s) => s.time);
  const project = useProject((s) => s.project);
  const selectedId = useProject((s) => s.selectedId);
  const dur = project ? projectDuration(project.data) : 0;
  const sel = project?.data.clips.find((c) => c.id === selectedId);

  useEffect(() => {
    if (!canvasRef.current) return;
    let r: Renderer | null = null;
    try {
      r = new Renderer(canvasRef.current, PREVIEW_W, PREVIEW_H);
      attachRenderer(r);
    } catch (e: any) {
      setErr(e.message);
    }
    return () => { attachRenderer(null); r?.destroy(); };
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const W = el.clientWidth - 8, H = el.clientHeight - 8;
      const h = Math.min(H, (W * 16) / 9);
      setSize({ w: Math.floor((h * 9) / 16), h: Math.floor(h) });
      requestStill();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Text direkt in der Vorschau verschieben (Finger oder Pencil)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (!sel?.text) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    useProject.getState().beginGesture();
    drag.current = { x: e.clientX, y: e.clientY, ox: sel.text.x, oy: sel.text.y };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !sel?.text) return;
    const nx = drag.current.ox + (e.clientX - drag.current.x) / size.w;
    const ny = drag.current.oy + (e.clientY - drag.current.y) / size.h;
    const snap = (v: number) => (Math.abs(v - 0.5) < 0.02 ? 0.5 : v);
    updateText(sel.id, { x: snap(Math.max(0, Math.min(1, nx))), y: snap(Math.max(0, Math.min(1, ny))) }, true);
  };
  const onUp = () => { drag.current = null; };

  return (
    <div className="flex flex-col h-full min-h-0 items-center">
      <div ref={wrapRef} className="flex-1 min-h-0 w-full grid place-items-center">
        <div className="relative shadow-2xl ring-1 ring-ink-600 rounded-md overflow-hidden bg-black" style={{ width: size.w, height: size.h }}>
          <canvas ref={canvasRef} className="w-full h-full block touch-none" data-testid="preview-canvas"
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            onDoubleClick={() => !sel?.text && togglePlay()} />
          {sel?.text && <div className="absolute top-2 left-1/2 -translate-x-1/2 chip !bg-black/60 pointer-events-none">Text ziehen zum Verschieben</div>}
          {err && <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-hot">{err}</div>}
        </div>
      </div>
      <div className="flex items-center gap-3 py-2 shrink-0">
        <span className="tabular-nums text-sm text-slate-300 w-16 text-right">{fmtTime(time, true)}</span>
        <button className="w-12 h-12 rounded-full bg-white text-ink-950 text-xl grid place-items-center" onClick={togglePlay} data-testid="play" aria-label="Abspielen">
          {playing ? '❚❚' : '▶'}
        </button>
        <span className="tabular-nums text-sm text-slate-500 w-16">{fmtTime(dur, true)}</span>
      </div>
    </div>
  );
}
