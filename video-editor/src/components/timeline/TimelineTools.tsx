// Kleine Werkzeugleiste über der Timeline: Auswahl/Roll/Slip/Slide, Mehrfachauswahl, Marker, In/Out
import { useUI } from '../../store/uiStore';
import { useProject } from '../../store/projectStore';
import { addMarker, setRangePoint } from '../../store/timelineActions';
import { haptic } from '../../ui/haptics';

const TOOLS = [
  { id: 'select', icon: '↖', label: 'Auswahl (V)' },
  { id: 'roll', icon: '⇹', label: 'Roll: Schnittpunkt verschieben (N)' },
  { id: 'slip', icon: '⇆', label: 'Slip: anderer Ausschnitt (Y)' },
  { id: 'slide', icon: '⇄', label: 'Slide: zwischen Nachbarn schieben (U)' },
] as const;

export default function TimelineTools() {
  const tool = useUI((s) => s.tool);
  const multi = useUI((s) => s.multi);
  const n = useProject((s) => s.selectedIds.length);
  return (
    <div className="flex items-center gap-0.5 px-1 h-9 shrink-0 bg-ink-900 border-t border-ink-800 overflow-x-auto scroll-thin" data-testid="timeline-tools">
      {TOOLS.map((t) => (
        <button key={t.id} title={t.label} aria-label={t.label} data-testid={`tool-mode-${t.id}`}
          className={`w-8 h-8 rounded-md text-sm ${tool === t.id ? 'bg-accent text-ink-950 font-bold' : 'text-slate-300'}`}
          onClick={() => { haptic('tap'); useUI.getState().setTool(t.id); }}>{t.icon}</button>
      ))}
      <span className="w-px bg-ink-600 mx-0.5" />
      <button title="Mehrfachauswahl" aria-label="Mehrfachauswahl" data-testid="multi-toggle"
        className={`h-8 px-1.5 rounded-md text-xs ${multi ? 'bg-accent text-ink-950 font-bold' : 'text-slate-300'}`}
        onClick={() => { const m = !multi; useUI.getState().setMulti(m); if (!m && n > 1) useProject.getState().select(null); }}>☑{multi && n ? ` ${n}` : ''}</button>
      <button title="Marker setzen (M)" aria-label="Marker setzen" data-testid="add-marker" className="w-8 h-8 rounded-md text-sm text-amber-300" onClick={() => addMarker()}>◆</button>
      <button title="In-Punkt (I)" aria-label="In-Punkt" data-testid="set-in" className="w-7 h-8 rounded-md text-xs text-slate-300 font-bold" onClick={() => setRangePoint('in')}>I</button>
      <button title="Out-Punkt (O)" aria-label="Out-Punkt" data-testid="set-out" className="w-7 h-8 rounded-md text-xs text-slate-300 font-bold" onClick={() => setRangePoint('out')}>O</button>
    </div>
  );
}
