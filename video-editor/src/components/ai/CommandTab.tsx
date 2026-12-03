// Anweisungen an die KI („Musik tauschen“, „Szene 2 länger“ …) – deutsch, offline
import { useState } from 'react';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { haptic } from '../../ui/haptics';
import { runCommand, EXAMPLES, type CommandResult } from '../../store/commandActions';
import { stagePlan, usePlan } from '../../store/planActions';

export default function CommandTab() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<{ q: string; a: string; ok: boolean }[]>([]);
  const hasAi = useProject((s) => !!s.project?.data.aiDirector);

  const send = async (q = text) => {
    if (!q.trim() || busy) return;
    setBusy('Wird umgesetzt …');
    try {
      let r: CommandResult = { done: [], unknown: true };
      const plan = await stagePlan(q.length > 40 ? q.slice(0, 38) + '…' : q, async () => { r = await runCommand(q, (_p, l) => setBusy(l)); });
      if (plan && (r.newVersion || r.scopes)) usePlan.setState({ plan: { ...plan, preferNew: r.newVersion, scopes: r.scopes } });
      if (!r.unknown && !plan) { setLog((l) => [{ q, a: 'Verstanden, aber es gibt nichts zu ändern.', ok: true }, ...l]); setText(''); }
      else if (r.unknown) { setLog((l) => [{ q, a: 'Nicht verstanden – probier eins der Beispiele unten.', ok: false }, ...l]); toast('Anweisung nicht verstanden', 'error'); }
      else { setLog((l) => [{ q, a: '✓ ' + r.done.join(' · '), ok: true }, ...l]); haptic('tap'); setText(''); }
    } catch (e: any) { setLog((l) => [{ q, a: String(e?.message || e), ok: false }, ...l]); toast(String(e?.message || e), 'error'); }
    finally { setBusy(null); }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="ki-command">
      <p className="text-sm text-slate-300">Sag der KI, was sie ändern soll. Mehrere Wünsche gehen in einem Satz („… und …“). Du siehst jede Änderung zuerst als Vorschau und entscheidest dann: übernehmen (ein Schritt, ↶ hebt ihn auf), als neue Version speichern oder verwerfen.</p>
      {!hasAi && <p className="text-xs text-slate-400">Tipp: Am besten zuerst „Auto-Schnitt“ machen. Musik, Szenenlängen, Zooms und Übergänge lassen sich aber auch so ändern.</p>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input className="field flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Mach das Video 20 Sekunden lang und die Musik epischer" enterKeyHint="send" data-testid="cmd-input" />
        <button type="submit" className="opt-on shrink-0" disabled={!text.trim() || !!busy} data-testid="cmd-send">{busy ? '…' : 'Los'}</button>
      </form>
      {busy && <div className="text-xs text-slate-300" data-testid="cmd-busy">{busy}</div>}
      <div className="flex flex-wrap gap-1.5">
        {EXAMPLES.map((e) => <button key={e} className="opt !text-xs" disabled={!!busy} onClick={() => send(e)} data-testid="cmd-example">{e}</button>)}
        <button className="opt !text-xs" onClick={() => useProject.getState().undo()} data-testid="cmd-undo">↶ Rückgängig</button>
      </div>
      {log.length > 0 && (
        <div className="flex flex-col gap-1.5" data-testid="cmd-log">
          {log.slice(0, 8).map((l, i) => (
            <div key={i} className="rounded-lg bg-ink-900 p-2 text-xs">
              <div className="text-slate-400">„{l.q}“</div>
              <div className={l.ok ? 'text-ok' : 'text-warn'} data-testid="cmd-answer">{l.a}</div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate-500">Funktioniert ohne Internet: Die Anweisungen werden direkt auf dem Gerät erkannt. Zum Sprechen statt Tippen: Mikrofon-Taste der iPhone/iPad-Tastatur (Diktieren).</p>
    </div>
  );
}
