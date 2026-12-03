// Vorschau einer KI-Änderung: Vorher/Nachher ansehen, auf Spuren beschränken, übernehmen oder verwerfen
import { useEffect, useMemo, useState } from 'react';
import { usePlan, showPlan, applyPlan, discardPlan, planAsNewVersion } from '../../store/planActions';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { haptic } from '../../ui/haptics';
import { SCOPE_LABEL, type Scope } from '../../ai/editPlan';

export default function PlanBar() {
  const plan = usePlan((s) => s.plan);
  const playing = useProject((s) => s.playing);
  const scopes = useMemo(() => [...new Set(plan?.changes.map((c) => c.scope) ?? [])] as Scope[], [plan]);
  const [on, setOn] = useState<Set<Scope>>(new Set());
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const want = plan?.scopes?.join();
  useEffect(() => { const w = plan?.scopes?.filter((x) => scopes.includes(x)); setOn(new Set(w?.length ? w : scopes)); setOpen(false); }, [scopes, want]);

  const apply = async () => {
    if (!on.size || busy) return;
    setBusy(true); useProject.getState().setPlaying(false);
    try { await applyPlan(on); haptic('tap'); toast('Übernommen – mit ↶ rückgängig', 'ok'); } catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(false);
  };
  const asNew = async () => {
    if (!on.size || busy) return;
    setBusy(true); useProject.getState().setPlaying(false);
    try { const p = await planAsNewVersion(on); toast(`Als neues Projekt gespeichert: „${p.name}“ – dieses Projekt bleibt unverändert`, 'ok'); } catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(false);
  };
  const discard = () => { useProject.getState().setPlaying(false); discardPlan(); toast('Verworfen – nichts geändert'); };

  useEffect(() => {
    if (!plan) return;
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); discard(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); plan.preferNew ? asNew() : apply(); }
      else if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); useProject.getState().setPlaying(!useProject.getState().playing); }
      else if (e.key === 'Tab') { e.preventDefault(); showPlan(plan.showing === 'after' ? 'before' : 'after'); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  if (!plan) return null;
  const counts = (s: Scope) => plan.changes.filter((c) => c.scope === s).length;
  return (
    <>
      {/* Timeline während der Vorschau sperren, damit nichts verloren geht */}
      <div className="fixed inset-0 z-[85]" onPointerDown={(e) => e.stopPropagation()} />
      <div className="fixed inset-x-2 bottom-2 z-[90] mx-auto max-w-2xl panel shadow-2xl p-3 flex flex-col gap-2 max-h-[60vh]" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} data-testid="plan-bar">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold truncate">👀 Vorschau: {plan.label}</div>
            <div className="text-xs text-slate-400">{plan.changes.length} Änderungen · noch nichts gespeichert</div>
          </div>
          <div className="flex rounded-lg overflow-hidden shrink-0" role="group" aria-label="Vorher oder nachher">
            <button className={plan.showing === 'before' ? 'opt-on !rounded-none' : 'opt !rounded-none'} onClick={() => showPlan('before')} data-testid="plan-before">Vorher</button>
            <button className={plan.showing === 'after' ? 'opt-on !rounded-none' : 'opt !rounded-none'} onClick={() => showPlan('after')} data-testid="plan-after">Nachher</button>
          </div>
          <button className="opt shrink-0" onClick={() => useProject.getState().setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Abspielen'} data-testid="plan-play">{playing ? '⏸' : '▶'}</button>
        </div>
        <div className="flex flex-wrap gap-1.5" data-testid="plan-scopes">
          {scopes.map((s) => (
            <label key={s} className={`${on.has(s) ? 'opt-on' : 'opt'} !min-h-[34px] !text-xs cursor-pointer`} data-testid={`plan-scope-${s}`}>
              <input type="checkbox" className="sr-only" checked={on.has(s)} onChange={(e) => setOn((x) => { const n = new Set(x); e.target.checked ? n.add(s) : n.delete(s); return n; })} />
              {on.has(s) ? '✓ ' : ''}{SCOPE_LABEL[s]} ({counts(s)})
            </label>
          ))}
          <button className="opt !min-h-[34px] !text-xs" onClick={() => setOpen(!open)} data-testid="plan-details">{open ? 'Liste ausblenden' : 'Was ändert sich?'}</button>
        </div>
        {open && (
          <ul className="text-xs overflow-y-auto min-h-0 flex flex-col gap-0.5 border-t border-ink-700 pt-1.5" data-testid="plan-list">
            {plan.changes.map((c, i) => (
              <li key={i} className={on.has(c.scope) ? '' : 'opacity-40 line-through'}>
                <span className={c.kind === 'add' ? 'text-ok' : c.kind === 'remove' ? 'text-warn' : 'text-slate-300'}>{c.kind === 'add' ? '+' : c.kind === 'remove' ? '−' : '~'}</span> <span className="text-slate-400">{SCOPE_LABEL[c.scope]}:</span> {c.text}
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-3 gap-1.5">
          <button className="opt" onClick={discard} disabled={busy} data-testid="plan-discard">✕ Verwerfen</button>
          <button className={plan.preferNew ? 'opt-on' : 'opt'} onClick={asNew} disabled={busy || !on.size} data-testid="plan-new">⎘ Als neue Version</button>
          <button className={plan.preferNew ? 'opt' : 'opt-on'} onClick={apply} disabled={busy || !on.size} data-testid="plan-apply">✓ Übernehmen</button>
        </div>
        <div className="text-[10px] text-slate-500 hidden sm:block">Tastatur: Enter = übernehmen · Esc = verwerfen · Tab = vorher/nachher · Leertaste = abspielen</div>
      </div>
    </>
  );
}
