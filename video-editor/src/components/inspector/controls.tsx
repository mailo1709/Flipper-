import type { ReactNode } from 'react';
import { useProject } from '../../store/projectStore';

export function Row({ label, children, right }: { label: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between items-center"><div className="label">{label}</div>{right}</div>
      {children}
    </div>
  );
}

/** Slider: live während des Ziehens, ein Undo-Eintrag pro Geste */
export function Slider({ value, min, max, step, onChange, fmt, testid }: { value: number; min: number; max: number; step: number; onChange: (v: number, live: boolean) => void; fmt?: (v: number) => string; testid?: string }) {
  return (
    <div className="flex items-center gap-3">
      <input type="range" min={min} max={max} step={step} value={value} data-testid={testid}
        onPointerDown={() => useProject.getState().beginGesture()}
        onPointerUp={() => useProject.getState().undoIfUnchanged()}
        onChange={(e) => onChange(+e.target.value, true)} />
      <span className="text-xs tabular-nums text-slate-300 min-w-[3rem] text-right shrink-0 whitespace-nowrap">{fmt ? fmt(value) : value}</span>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, testid }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; testid?: string }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1 -mx-1 px-1">
      {options.map((o) => <button key={o.id} data-testid={testid ? `${testid}-${o.id}` : undefined} className={value === o.id ? 'opt-on' : 'opt'} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}

export const pct = (v: number) => Math.round(v * 100) + '%';
export const sec = (v: number) => v.toFixed(1) + 's';

export function Section({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4 p-3 pb-6 overflow-y-auto h-full scroll-thin" data-testid="inspector">{children}</div>;
}
