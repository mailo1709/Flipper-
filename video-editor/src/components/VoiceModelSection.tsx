import { useEffect, useRef, useState } from 'react';
import { VOICES, voiceReady, downloadVoice, importVoiceZip, deleteVoice, type Voice } from '../tts/voices';
import { fmtBytes } from '../storage/persist';
import { toast } from '../store/uiStore';
import { phonemeTest } from '../tts/tts';

/** Offline-Vorlesestimmen (Piper) im Download-Center */
export default function VoiceModelSection() {
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const [prog, setProg] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const refresh = async () => { const r: Record<string, boolean> = {}; for (const v of VOICES) r[v.id] = await voiceReady(v); setReady(r); };
  useEffect(() => { refresh(); }, []);
  const load = async (v: Voice) => {
    try { await downloadVoice(v, (d, t) => setProg(`${v.label} · ${fmtBytes(d)} / ~${fmtBytes(t)}`)); toast(`Stimme „${v.label}“ geladen – Vorlesen geht jetzt offline`, 'ok'); }
    catch (e: any) { toast('Stimmen-Download: ' + e.message, 'error'); }
    setProg(null); refresh();
  };
  return (
    <div className="panel p-3 flex flex-col gap-2" data-testid="voice-section">
      <div className="text-sm">🗣 <b>Vorlesestimmen</b> (Piper, deutsch) – für „Skript vorlesen lassen“ im KI-Studio</div>
      {prog && <div className="text-xs text-accent">{prog}</div>}
      {VOICES.map((v) => (
        <div key={v.id} className="flex items-center justify-between gap-2 text-sm" data-testid={`voice-${v.id}`}>
          <span className="min-w-0"><b>{v.label}</b> <span className="text-xs text-slate-400">~{v.mb} MB · {v.note}</span></span>
          {ready[v.id]
            ? <span className="flex items-center gap-2 shrink-0"><span className="text-ok text-xs">✓ geladen</span><button className="opt !text-xs" onClick={async () => { await deleteVoice(v); refresh(); }}>Löschen</button></span>
            : <button className="opt-on !text-xs shrink-0" disabled={!!prog || !navigator.onLine} onClick={() => load(v)} data-testid={`voice-dl-${v.id}`}>⬇️ Laden</button>}
        </div>
      ))}
      <div className="flex flex-wrap gap-1.5">
        <button className="opt" disabled={!!prog} onClick={() => ref.current?.click()}>🗜️ Aus ZIP (.onnx + .onnx.json)</button>
        <button className="opt" disabled={!!prog} data-testid="voice-selftest" onClick={async () => {
          setProg('Sprach-Baustein wird geprüft …');
          try { const ids = await phonemeTest('Guten Morgen, wir sind auf dem Meer.'); setProg(null); toast(`✓ Sprach-Baustein funktioniert offline (${ids.length} Laute erkannt)`, 'ok'); }
          catch (e: any) { setProg(null); toast('Sprach-Baustein: ' + e.message, 'error'); }
        }}>🔧 Selbsttest</button>
      </div>
      <p className="text-[11px] text-slate-500">Der Sprach-Baustein (Aussprache, ~19 MB) ist schon in der App. Eine Stimme reicht; „Thorsten“ klingt am natürlichsten.</p>
      <input ref={ref} type="file" accept=".zip" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        setProg('Importiere …');
        try { const n = await importVoiceZip(f); toast(n ? `${n} Stimme(n) übernommen` : 'Keine passende Stimme in der ZIP gefunden', n ? 'ok' : 'error'); } catch (err: any) { toast(err.message, 'error'); }
        setProg(null); refresh();
      }} />
    </div>
  );
}
