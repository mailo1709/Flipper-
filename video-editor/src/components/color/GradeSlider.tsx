// Profi-Regler: Name, Wert zum Antippen (Zahl eintippen), ⟲ zurück, − / + für feine Schritte, Doppeltipp = Standard.
// Ziehen ist ein Rückgängig-Schritt; Zahleneingabe und ± ebenfalls je ein Schritt.
import { useState } from 'react';
import { useProject } from '../../store/projectStore';

export interface GradeSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Standardwert (Zurücksetzen) */
  def?: number;
  /** Anzeigefaktor: angezeigt wird value × scale (z. B. 100 für Prozent) */
  scale?: number;
  unit?: string;
  /** Vorzeichen anzeigen (+12) */
  signed?: boolean;
  /** eigene Beschriftung des Werts (statt Zahl) */
  fmt?: (v: number) => string;
  onChange: (v: number, live: boolean) => void;
  testid?: string;
}

const round = (v: number, step: number) => { const d = Math.max(0, Math.ceil(-Math.log10(step))); return +v.toFixed(d); };

export default function GradeSlider({ label, value, min, max, step, def = 0, scale = 100, unit = '', signed = true, fmt, onChange, testid }: GradeSliderProps) {
  const [edit, setEdit] = useState<string | null>(null);
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const shown = value * scale;
  const dispDigits = step * scale < 1 ? 1 : 0;
  const text = fmt ? fmt(value) : `${signed && shown > 0.05 ? '+' : ''}${shown.toFixed(dispDigits)}${unit}`;
  const changed = Math.abs(value - def) > step / 2;
  const commit = (raw: string) => {
    setEdit(null);
    const n = parseFloat(raw.replace(',', '.'));
    if (Number.isFinite(n)) onChange(round(clamp(n / scale), step), false);
  };
  const nudge = (dir: number) => onChange(round(clamp(value + dir * step), step), false);
  return (
    <div className="flex flex-col gap-0.5 min-w-0" data-testid={testid ? `${testid}-row` : undefined}>
      <div className="flex items-center gap-1 text-xs min-h-[26px]">
        <span className={`flex-1 truncate ${changed ? 'text-slate-100' : 'text-slate-400'}`}>{label}</span>
        {edit !== null ? (
          <input autoFocus inputMode="decimal" className="w-16 rounded bg-ink-950 ring-1 ring-accent px-1 py-0.5 text-right tabular-nums text-xs" value={edit}
            onChange={(e) => setEdit(e.target.value)} onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); if (e.key === 'Escape') setEdit(null); }}
            data-testid={testid ? `${testid}-num` : undefined} aria-label={`${label} Wert`} />
        ) : (
          <button className="tabular-nums text-slate-200 px-1.5 py-0.5 rounded hover:bg-ink-700 min-w-[3rem] text-right" title="Antippen für Zahleneingabe"
            onClick={() => setEdit((Math.round(shown * 100) / 100).toString())} data-testid={testid ? `${testid}-val` : undefined}>{text}</button>
        )}
        <button className={`w-6 h-6 rounded text-[11px] ${changed ? 'text-slate-300 hover:bg-ink-700' : 'text-transparent pointer-events-none'}`} onClick={() => onChange(def, false)}
          aria-label={`${label} zurücksetzen`} data-testid={testid ? `${testid}-reset` : undefined}>⟲</button>
      </div>
      <div className="flex items-center gap-1">
        <button className="w-7 h-7 shrink-0 rounded-md bg-ink-700 text-slate-300 text-sm leading-none" onClick={() => nudge(-1)} aria-label={`${label} weniger`}>−</button>
        <input type="range" min={min} max={max} step={step} value={value} className="flex-1 min-w-0" data-testid={testid} aria-label={label}
          onPointerDown={() => useProject.getState().beginGesture()}
          onPointerUp={() => useProject.getState().undoIfUnchanged()}
          onDoubleClick={() => onChange(def, false)}
          onChange={(e) => onChange(+e.target.value, true)} />
        <button className="w-7 h-7 shrink-0 rounded-md bg-ink-700 text-slate-300 text-sm leading-none" onClick={() => nudge(1)} aria-label={`${label} mehr`}>+</button>
      </div>
    </div>
  );
}
