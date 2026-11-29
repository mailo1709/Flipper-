import { useEffect, useRef, useState } from 'react';
import { modelStatus, downloadModel, importModelZip, deleteModel } from '../subtitles/model';
import { fmtBytes } from '../storage/persist';
import { toast } from '../store/uiStore';

/** Untertitel-Modell (Whisper) im Download-Center */
export default function ModelSection() {
  const [st, setSt] = useState<{ ready: boolean; bytes: number } | null>(null);
  const [prog, setProg] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const refresh = () => modelStatus().then(setSt);
  useEffect(() => { refresh(); }, []);
  return (
    <div className="panel p-3 flex flex-col gap-2" data-testid="model-section">
      <div className="flex justify-between items-center gap-2 text-sm">
        <span>🗣 <b>Untertitel-Modell</b> (Whisper tiny, ~45 MB)</span>
        <span className={st?.ready ? 'text-emerald-300' : 'text-slate-400'} data-testid="model-status">{st?.ready ? `✓ geladen (${fmtBytes(st.bytes)})` : 'nicht geladen'}</span>
      </div>
      {prog && <div className="text-xs text-accent">{prog}</div>}
      <div className="flex flex-wrap gap-1.5">
        {!st?.ready && <button className="opt-on" disabled={!!prog || !navigator.onLine} data-testid="model-download" onClick={async () => {
          try { await downloadModel((d, t, f) => setProg(`${f.split('/').pop()} · ${fmtBytes(d)} / ~${fmtBytes(t)}`)); toast('Modell geladen – Untertitel gehen jetzt offline', 'ok'); }
          catch (e: any) { toast('Modell-Download: ' + e.message, 'error'); }
          setProg(null); refresh();
        }}>⬇️ Laden</button>}
        <button className="opt" disabled={!!prog} onClick={() => ref.current?.click()}>🗜️ Aus ZIP (PC-Downloader)</button>
        {st?.ready && <button className="opt" onClick={async () => { await deleteModel(); refresh(); }}>Löschen</button>}
      </div>
      <input ref={ref} type="file" accept=".zip" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        setProg('Importiere …');
        try { const n = await importModelZip(f); toast(`${n} Modelldateien übernommen`, n >= 7 ? 'ok' : 'error'); } catch (err: any) { toast(err.message, 'error'); }
        setProg(null); refresh();
      }} />
    </div>
  );
}
