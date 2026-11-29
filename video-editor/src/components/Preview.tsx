import { useEffect, useRef, useState } from 'react';
import { Renderer } from '../engine/renderer';
import { attachRenderer, togglePlay, requestStill } from '../engine/player';
import { useProject } from '../store/projectStore';
import { useUI } from '../store/uiStore';
import { updateText } from '../store/actions';
import { previewDragHandler } from './previewDrag';

const PREVIEW_W = 720;
const PREVIEW_H = 1280;

/** 9:16-Vorschau. Tippen = Play/Pause; ausgewählten Text/Clip direkt verschieben. */
export default function Preview() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 200, h: 356 });
  const [err, setErr] = useState<string | null>(null);
  const fullscreen = useUI((s) => s.fullscreen);
  const sel = useProject((s) => s.project?.data.clips.find((c) => c.id === s.selectedId));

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
      const h = Math.max(100, Math.min(H, (W * 16) / 9));
      setSize({ w: Math.floor((h * 9) / 16), h: Math.floor(h) });
      requestStill();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fullscreen]);

  // Ziehen: Text-Position bzw. (ab Etappe 4) Clip-Transformation
  const drag = useRef<{ x: number; y: number; moved: boolean; apply?: (dx: number, dy: number) => void } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    let apply: ((dx: number, dy: number) => void) | undefined;
    if (sel?.text) {
      const ox = sel.text.x, oy = sel.text.y, id = sel.id;
      const snapC = (v: number) => (Math.abs(v - 0.5) < 0.02 ? 0.5 : v);
      apply = (dx, dy) => updateText(id, { x: snapC(Math.max(0, Math.min(1, ox + dx))), y: snapC(Math.max(0, Math.min(1, oy + dy))) }, true);
    } else if (sel) apply = previewDragHandler(sel);
    drag.current = { x: e.clientX, y: e.clientY, moved: false, apply };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / size.w, dy = (e.clientY - d.y) / size.h;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    if (!d.moved && d.apply) useProject.getState().beginGesture();
    d.moved = true;
    d.apply?.(dx, dy);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) togglePlay();
  };

  return (
    <div className={fullscreen ? 'fixed inset-0 z-[60] bg-black flex flex-col' : 'flex-1 min-h-0 flex flex-col'}>
      <div ref={wrapRef} className="flex-1 min-h-0 w-full grid place-items-center">
        <div className="relative rounded-md overflow-hidden bg-black ring-1 ring-ink-700" style={{ width: size.w, height: size.h }}>
          <canvas ref={canvasRef} className="w-full h-full block touch-none" data-testid="preview-canvas"
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => (drag.current = null)} />
          {err && <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-hot">{err}</div>}
        </div>
      </div>
      {fullscreen && (
        <button className="absolute right-3 w-11 h-11 rounded-full bg-white/15 text-xl" style={{ top: 'calc(env(safe-area-inset-top) + 8px)' }} onClick={() => useUI.getState().setFullscreen(false)} aria-label="Vollbild beenden">✕</button>
      )}
    </div>
  );
}
