import { useRef, type ReactNode } from 'react';

/** Bottom-Sheet fürs Handy: wischen nach unten oder ✓ schließt */
export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const start = useRef<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const down = (e: React.PointerEvent) => { start.current = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    if (start.current == null || !ref.current) return;
    ref.current.style.transform = `translateY(${Math.max(0, e.clientY - start.current)}px)`;
  };
  const up = (e: React.PointerEvent) => {
    if (start.current == null || !ref.current) return;
    const dy = e.clientY - start.current;
    start.current = null;
    ref.current.style.transform = '';
    if (dy > 80) onClose();
  };
  return (
    <div ref={ref} className="absolute inset-x-0 bottom-0 z-40 flex flex-col bg-ink-800 rounded-t-2xl border-t border-ink-600 shadow-[0_-12px_40px_rgba(0,0,0,0.6)] transition-transform"
      style={{ height: 'min(62%, 560px)', paddingBottom: 'env(safe-area-inset-bottom)' }} data-testid="sheet">
      <div className="flex items-center justify-between px-3 pt-1 shrink-0 touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <span className="w-11" />
        <div className="flex flex-col items-center py-1">
          <div className="w-10 h-1.5 rounded bg-ink-500 mb-1" />
          <span className="text-sm font-semibold">{title}</span>
        </div>
        <button className="w-11 h-11 grid place-items-center text-xl text-accent" onClick={onClose} aria-label="Fertig" data-testid="sheet-close">✓</button>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
