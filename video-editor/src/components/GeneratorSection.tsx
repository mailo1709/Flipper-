// Download-Center: Pakete, die easyCut selbst erzeugt (ohne Internet, ohne Lizenzfragen)
import { db } from '../db/db';
import { useLive } from '../hooks/useLive';
import { GEN_PACKS, runGenerator, stopGenerator, useGen, type GenPackId } from '../library/generator/run';
import { useLuts } from '../library/lut';
import { fmtBytes } from '../storage/persist';
import { toast } from '../store/uiStore';

/** Probe-Menge: bewegte Videos brauchen länger, davon nur wenige */
const sampleOf = (id: GenPackId) => (id === 'gen-loops' ? 4 : 12);

export default function GeneratorSection() {
  const gen = useGen();
  const luts = useLuts((s) => s.list);
  const counts = useLive(async () => {
    const out: Record<string, number> = {};
    for (const p of GEN_PACKS) if (p.id !== 'gen-looks') out[p.id] = await db.assets.where('pack').equals(p.id).count();
    return out;
  }, [gen.done, gen.running], {} as Record<string, number>);
  const have = (id: GenPackId) => (id === 'gen-looks' ? luts.filter((l) => l.pack === id).length : counts[id] ?? 0);
  const start = async (id: GenPackId, limit?: number) => {
    try { const n = await runGenerator(id, limit); toast(n ? `${n} neu erzeugt` : 'Schon alles da', 'ok'); }
    catch (e: any) { if (e?.message !== 'Läuft schon') toast('Erzeugen: ' + e.message, 'error'); }
  };
  return (
    <div className="panel p-3 flex flex-col gap-2" data-testid="generator">
      <div className="text-sm font-semibold">🛠 Selbst erzeugen – ohne Internet</div>
      <p className="text-xs text-slate-400">Diese Pakete berechnet easyCut direkt auf dem Gerät. Kein Download, keine Lizenzfragen – das geht auch an Bord.</p>
      {GEN_PACKS.map((p) => {
        const total = p.total(), done = have(p.id), active = gen.running === p.id;
        return (
          <div key={p.id} className="rounded-xl bg-ink-900 p-2.5 flex flex-col gap-1.5" data-testid={`gen-${p.id}`}>
            <div className="flex items-center gap-2">
              <span className="text-xl w-7 text-center">{p.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold">{p.label}</div>
                <div className="text-[11px] text-slate-400 truncate">{p.desc}</div>
              </div>
              <div className="text-xs text-slate-300 text-right shrink-0" data-testid={`gen-count-${p.id}`}>{done.toLocaleString('de-DE')} / {total.toLocaleString('de-DE')}<div className="text-[10px] text-slate-500">ca. {fmtBytes(total * p.avgMB * 1024 * 1024)}</div></div>
            </div>
            {active && (
              <div className="h-2 rounded bg-ink-950 overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${(gen.done / Math.max(1, gen.total)) * 100}%` }} /></div>
            )}
            <div className="flex gap-1.5">
              {active ? <button className="opt" onClick={stopGenerator} data-testid={`gen-stop-${p.id}`}>⏸ Anhalten</button> : (
                <>
                  <button className="opt-on" disabled={!!gen.running || done >= total} onClick={() => start(p.id)} data-testid={`gen-start-${p.id}`}>{done >= total ? '✓ Fertig' : done ? '▶ Weiter erzeugen' : '▶ Alle erzeugen'}</button>
                  {done < sampleOf(p.id) && <button className="opt" disabled={!!gen.running} onClick={() => start(p.id, sampleOf(p.id))} data-testid={`gen-sample-${p.id}`}>Probe ({sampleOf(p.id)})</button>}
                </>
              )}
            </div>
          </div>
        );
      })}
      {gen.error && <div className="text-xs text-hot">Fehler: {gen.error}</div>}
    </div>
  );
}
