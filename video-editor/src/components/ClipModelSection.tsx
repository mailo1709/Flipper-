import { useEffect, useRef, useState } from 'react';
import { clipStatus, downloadClip, importClipZip, deleteClip, CLIP_MB, CLIP_FILES } from '../vision/clipModel';
import { fmtBytes } from '../storage/persist';
import { toast } from '../store/uiStore';

/** Bild-KI (CLIP) im Download-Center */
export default function ClipModelSection() {
  const [st, setSt] = useState<{ ready: boolean; bytes: number } | null>(null);
  const [prog, setProg] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const refresh = () => clipStatus().then(setSt);
  useEffect(() => { refresh(); }, []);
  return (
    <div className="panel p-3 flex flex-col gap-2" data-testid="clip-section">
      <div className="flex justify-between items-center gap-2 text-sm">
        <span>🏷 <b>Bild-KI</b> (CLIP, ~{CLIP_MB} MB) – erkennt Meer, Schiff, Strand … in deinen Clips</span>
        <span className={st?.ready ? 'text-ok' : 'text-slate-400'} data-testid="clip-status">{st?.ready ? `✓ geladen (${fmtBytes(st.bytes)})` : 'nicht geladen'}</span>
      </div>
      {prog && <div className="text-xs text-accent">{prog}</div>}
      <div className="flex flex-wrap gap-1.5">
        {!st?.ready && <button className="opt-on" disabled={!!prog || !navigator.onLine} data-testid="clip-download" onClick={async () => {
          try { await downloadClip((d, t, f) => setProg(`${f.split('/').pop()} · ${fmtBytes(d)} / ~${fmtBytes(t)}`)); toast('Bild-KI geladen – Stichwörter gehen jetzt offline', 'ok'); }
          catch (e: any) { toast('Bild-KI-Download: ' + e.message, 'error'); }
          setProg(null); refresh();
        }}>⬇️ Laden</button>}
        <button className="opt" disabled={!!prog} onClick={() => ref.current?.click()}>🗜️ Aus ZIP (PC-Downloader)</button>
        {st?.ready && <button className="opt" onClick={async () => { await deleteClip(); refresh(); }}>Löschen</button>}
      </div>
      <p className="text-[11px] text-slate-500">Optional. Hilft der KI, zu jedem Satz im Voiceover den passenden eigenen Clip zu finden – auch wenn er nur „IMG_1234“ heißt.</p>
      <input ref={ref} type="file" accept=".zip" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        setProg('Importiere …');
        try { const n = await importClipZip(f); toast(`${n} Modelldateien übernommen`, n >= CLIP_FILES.length ? 'ok' : 'error'); } catch (err: any) { toast(err.message, 'error'); }
        setProg(null); refresh();
      }} />
    </div>
  );
}
