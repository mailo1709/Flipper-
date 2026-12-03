// KI-Modi: Assistent (Vorschläge), Teilautomatisch (ausgewählte Aufgaben), Autopilot (Auto-Schnitt / Story Factory)
import { useState } from 'react';
import { analyzeProject, type Suggestion } from '../../store/assistActions';
import { toast, useUI } from '../../store/uiStore';
import { stagePlan } from '../../store/planActions';

export default function AssistTab({ onAutopilot, onClose }: { onAutopilot: () => void; onClose: () => void }) {
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const scan = async () => {
    setBusy('Projekt wird geprüft …');
    try { const l = await analyzeProject((_, label) => setBusy(label)); setList(l); setSel(new Set(l.filter((s) => s.id !== 'subs' && s.id !== 'format' && s.id !== 'missing').map((s) => s.id))); setDone({}); }
    catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(null);
  };
  const run = async (items: Suggestion[]) => {
    const res: Record<string, string> = {};
    try {
      const plan = await stagePlan(items.length === 1 ? items[0].title : `${items.length} Vorschläge`, async () => {
        for (const s of items) {
          if (done[s.id]) continue;
          setBusy(s.title + ' …');
          try { res[s.id] = (await s.apply()) || '✓'; } catch (e: any) { res[s.id] = 'Fehler: ' + (e?.message || e); }
        }
      });
      setDone((x) => ({ ...x, ...res }));
      if (!plan) toast('Keine Änderung nötig', 'ok');
    } catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(null);
  };

  return (
    <div className="flex flex-col gap-3" data-testid="ki-assist">
      <div className="grid sm:grid-cols-3 gap-2 text-xs">
        <div className="panel p-2.5"><b className="text-sm">🧭 Assistent</b><p className="text-slate-400 mt-1">Prüft dein Projekt und schlägt vor. Du entscheidest je Vorschlag.</p></div>
        <div className="panel p-2.5"><b className="text-sm">☑️ Teilautomatisch</b><p className="text-slate-400 mt-1">Haken setzen und nur die gewählten Aufgaben automatisch erledigen lassen.</p></div>
        <div className="panel p-2.5 flex flex-col gap-1.5"><b className="text-sm">🚀 Autopilot</b><p className="text-slate-400">Kompletter Rohschnitt aus deinem Material oder aus einem Skript.</p>
          <div className="flex gap-1.5 flex-wrap"><button className="opt !min-h-[32px] !text-[11px]" onClick={onAutopilot} data-testid="assist-autopilot">Auto-Schnitt</button><button className="opt !min-h-[32px] !text-[11px]" onClick={() => { onClose(); useUI.getState().setModal('story'); }} data-testid="assist-story">Story Factory</button></div>
        </div>
      </div>
      {busy ? <div className="text-sm text-slate-300" data-testid="assist-busy">⏳ {busy}</div> : <button className="opt-on !py-3" onClick={scan} data-testid="assist-scan">{list ? '🔁 Erneut prüfen' : '🔍 Projekt prüfen'}</button>}
      {list && list.length === 0 && <div className="text-sm text-ok" data-testid="assist-none">✓ Keine Vorschläge – dein Projekt sieht gut aus.</div>}
      {list && list.length > 0 && (
        <div className="flex flex-col gap-1.5" data-testid="assist-list">
          {list.map((s) => (
            <div key={s.id} className="panel p-2.5 flex items-start gap-2" data-testid={`assist-${s.id.split('-')[0]}`}>
              <input type="checkbox" className="w-5 h-5 mt-0.5" checked={sel.has(s.id)} disabled={!!done[s.id]} onChange={(e) => setSel((x) => { const n = new Set(x); e.target.checked ? n.add(s.id) : n.delete(s.id); return n; })} />
              <div className="flex-1 min-w-0"><div className="text-sm font-semibold">{s.title}</div><div className="text-xs text-slate-400">{s.detail}</div>{done[s.id] && <div className="text-xs text-ok mt-0.5">{done[s.id]}</div>}</div>
              <button className="opt !min-h-[34px] !text-xs shrink-0" disabled={!!busy || !!done[s.id]} onClick={() => run([s])} data-testid="assist-apply">Anwenden</button>
            </div>
          ))}
          <button className="opt-on !py-2.5" disabled={!!busy || ![...sel].some((id) => !done[id])} onClick={() => run(list.filter((s) => sel.has(s.id)))} data-testid="assist-apply-sel">☑️ Ausgewählte anwenden ({[...sel].filter((id) => !done[id]).length})</button>
        </div>
      )}
      <p className="text-[11px] text-slate-500">Die KI ändert nie deine Originaldateien. Du siehst alles zuerst als Vorschau und entscheidest dann, was übernommen wird.</p>
    </div>
  );
}
