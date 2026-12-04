// Smart Asset Finder: Medien mit einem Satz suchen („Sonnenuntergang am Meer“), Ähnliches finden, direkt in die Timeline
import { useEffect, useRef, useState } from 'react';
import type { Asset } from '../../types';
import { useUI, toast } from '../../store/uiStore';
import { useProject } from '../../store/projectStore';
import { db } from '../../db/db';
import { addAsset } from '../../store/actions';
import { useFileUrl } from '../../hooks/useFileUrl';
import { haptic } from '../../ui/haptics';
import { clipStatus } from '../../vision/clipModel';
import { indexAssets, indexStatus, searchBySentence, similarTo, type Hit } from '../../vision/finder';

function HitCard({ h, onSimilar }: { h: Hit; onSimilar: (a: Asset) => void }) {
  const a = h.asset;
  const url = useFileUrl(a.thumbPath ?? (a.kind === 'image' ? a.path : undefined));
  return (
    <div className="panel overflow-hidden flex flex-col" data-testid="finder-hit">
      <div className="aspect-video bg-ink-950 relative">
        {url && <img src={url} alt="" className="w-full h-full object-cover" />}
        <span className="absolute top-1 left-1 text-[10px] bg-black/70 rounded px-1">{a.kind === 'video' ? '🎬' : '🖼'} {Math.round(h.score * 100)}</span>
      </div>
      <div className="p-1.5 flex flex-col gap-1">
        <div className="text-[11px] truncate">{a.title}</div>
        <div className="grid grid-cols-2 gap-1">
          <button className="opt !min-h-[30px] !text-[11px]" onClick={() => { addAsset(a); haptic('tap'); toast(`„${a.title}“ in die Timeline gelegt`, 'ok'); }} data-testid="finder-add">+ Timeline</button>
          <button className="opt !min-h-[30px] !text-[11px]" onClick={() => onSimilar(a)} data-testid="finder-similar">Ähnliche</button>
        </div>
      </div>
    </div>
  );
}

export default function FinderTab() {
  const [model, setModel] = useState<boolean | null>(null);
  const [st, setSt] = useState<{ done: number; total: number } | null>(null);
  const [busy, setBusy] = useState<{ p: number; label: string } | null>(null);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ title: string; hits: Hit[]; note?: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const refresh = () => indexStatus().then(setSt).catch(() => {});
  useEffect(() => { clipStatus().then((s) => setModel(s.ready)).catch(() => setModel(false)); refresh(); }, []);

  const index = async () => {
    abort.current = new AbortController();
    setBusy({ p: 0, label: 'Start …' });
    try { const n = await indexAssets((p, label) => setBusy({ p, label }), abort.current.signal); toast(`${n} Medien analysiert`, 'ok'); }
    catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(null); abort.current = null; refresh();
  };
  const search = async () => {
    if (!q.trim()) return;
    setBusy({ p: 0, label: 'Suche …' });
    try {
      const r = await searchBySentence(q, (p, label) => setBusy({ p, label }));
      setRes({ title: `„${q}“`, hits: r.hits, note: r.unknown.length ? `Diese Wörter kennt die Übersetzung nicht, sie werden so weitergegeben: ${r.unknown.join(', ')}` : undefined });
    } catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(null);
  };
  const similar = async (a: Asset) => {
    try { setRes({ title: `Ähnlich wie „${a.title}“`, hits: await similarTo(a.id) }); }
    catch (e: any) { toast(String(e?.message || e), 'error'); }
  };

  const fromTimeline = async () => {
    const s = useProject.getState(), d = s.project?.data;
    const v = d?.clips.filter((c) => c.track === 'video' && c.assetId).sort((a, b) => a.start - b.start) ?? [];
    const c = v.find((x) => x.id === s.selectedId) ?? v.find((x) => s.time >= x.start && s.time < x.start + x.duration) ?? v[0];
    const a = c?.assetId ? await db.assets.get(c.assetId) : undefined;
    if (!a) { toast('Kein Video oder Bild in der Timeline', 'error'); return; }
    similar(a);
  };

  return (
    <div className="flex flex-col gap-3" data-testid="ki-finder">
      <p className="text-sm text-slate-300">Finde Bilder und Videos mit einem Satz, z. B. „Sonnenuntergang am Meer“ oder „Autos bei Nacht mit Regen“. Die Bild-KI schaut sich dafür jedes Medium einmal an und merkt sich das.</p>
      {model === false && (
        <div className="rounded-xl bg-warn/15 text-warn p-3 text-sm" data-testid="finder-nomodel">
          Dafür wird die Bild-KI gebraucht (einmalig ca. 150 MB, danach offline). <button className="underline" onClick={() => useUI.getState().setModal('downloads')}>Im Download-Center laden</button>
        </div>
      )}
      <div className="flex items-center gap-2 text-xs text-slate-400" data-testid="finder-status">
        <span className="flex-1">{st ? `${st.done} von ${st.total} Bildern/Videos analysiert` : '…'}</span>
        {!busy && st && st.done < st.total && <button className="opt !min-h-[34px] !text-xs" disabled={!model} onClick={index} data-testid="finder-index">Medien analysieren</button>}
      </div>
      {busy && (
        <div className="flex flex-col gap-1.5" data-testid="finder-busy">
          <div className="text-xs text-slate-300">{busy.label}</div>
          <div className="h-2 rounded bg-ink-950 overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${Math.round(busy.p * 100)}%` }} /></div>
          {abort.current && <button className="opt" onClick={() => abort.current?.abort()}>Pause (später weiter)</button>}
        </div>
      )}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <input className="field flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="z. B. Delfine im Meer" enterKeyHint="search" data-testid="finder-input" />
        <button type="submit" className="opt-on shrink-0" disabled={!q.trim() || !!busy || !model || !st?.done} data-testid="finder-go">Suchen</button>
      </form>
      <button className="opt !text-xs self-start" disabled={!st?.done || !!busy} onClick={fromTimeline} data-testid="finder-like-clip">🧬 Ähnliche Aufnahmen wie der ausgewählte Clip</button>
      {res && (
        <div className="flex flex-col gap-2" data-testid="finder-results">
          <div className="text-sm font-semibold">{res.title}: {res.hits.length ? `${res.hits.length} Treffer` : 'nichts Passendes gefunden'}</div>
          {res.note && <div className="text-[11px] text-slate-400">{res.note}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{res.hits.map((h) => <HitCard key={h.asset.id} h={h} onSimilar={similar} />)}</div>
        </div>
      )}
      <p className="text-[11px] text-slate-500">Läuft ohne Internet. Gespeichert werden nur kleine Fingerabdrücke, keine Bilder. Personen werden nicht wiedererkannt (keine Gesichtserkennung). Die Zahl auf dem Bild zeigt, wie gut es passt.</p>
    </div>
  );
}
