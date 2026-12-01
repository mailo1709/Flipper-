// Ziehbare Trennlinie (Finger, Pencil, Trackpad, Maus). Doppelklick = Standardgröße.
import { useRef } from 'react';

export default function Splitter({ dir, value, min, max, onChange, onReset, invert, testid }: {
  dir: 'x' | 'y'; value: number; min: number; max: number; onChange: (v: number) => void; onReset?: () => void; invert?: boolean; testid?: string;
}) {
  const start = useRef<{ p: number; v: number } | null>(null);
  return (
    <div role="separator" aria-orientation={dir === 'x' ? 'vertical' : 'horizontal'} data-testid={testid}
      className={`${dir === 'x' ? 'w-2 cursor-col-resize' : 'h-2 cursor-row-resize'} shrink-0 bg-ink-800 hover:bg-accent/40 active:bg-accent/60 touch-none flex items-center justify-center`}
      onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); start.current = { p: dir === 'x' ? e.clientX : e.clientY, v: value }; }}
      onPointerMove={(e) => {
        const s = start.current; if (!s) return;
        const d = (dir === 'x' ? e.clientX : e.clientY) - s.p;
        onChange(Math.max(min, Math.min(max, s.v + (invert ? -d : d))));
      }}
      onPointerUp={() => { start.current = null; }} onPointerCancel={() => { start.current = null; }}
      onDoubleClick={onReset}>
      <span className={`${dir === 'x' ? 'w-0.5 h-8' : 'h-0.5 w-8'} rounded bg-ink-500`} />
    </div>
  );
}
