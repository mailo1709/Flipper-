import { useEffect, useState } from 'react';
import Modal from '../Modal';
import { storageReport, clearExports, pruneVersions, type StorageArea } from '../../library/storageReport';
import { fmtBytes } from '../../storage/persist';
import { toast } from '../../store/uiStore';

const COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#f59e0b', '#60a5fa', '#f87171', '#a3e635', '#e879f9', '#94a3b8', '#fbbf24', '#2dd4bf'];

export default function StorageOverview({ onClose }: { onClose: () => void }) {
  const [r, setR] = useState<{ areas: StorageArea[]; total: number; quota: number; usage: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => storageReport().then(setR).catch((e) => toast('Speicher: ' + e.message, 'error'));
  useEffect(() => { load(); }, []);
  const act = async (fn: () => Promise<string>) => { setBusy(true); try { toast(await fn(), 'ok'); await load(); } catch (e: any) { toast(String(e?.message || e), 'error'); } finally { setBusy(false); } };
  const shown = r?.areas.filter((a) => a.bytes > 0) ?? [];
  const free = r && r.quota ? Math.max(0, r.quota - r.usage) : 0;
  return (
    <Modal title="💾 Speicher-Übersicht" onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="storage-overview">
        {!r ? <div className="text-sm text-slate-400">Wird berechnet …</div> : (
          <>
            <div className="text-sm">easyCut belegt <b>{fmtBytes(r.usage || r.total)}</b>{r.quota ? <> · frei: <b>{fmtBytes(free)}</b></> : null}</div>
            <div className="h-4 rounded-full overflow-hidden flex bg-ink-950" aria-hidden>
              {shown.map((a, i) => <div key={a.id} style={{ width: `${(a.bytes / Math.max(1, r.total)) * 100}%`, background: COLORS[i % COLORS.length] }} />)}
            </div>
            <div className="flex flex-col gap-1.5">
              {r.areas.map((a) => (
                <div key={a.id} className="panel px-3 py-2 flex items-center gap-3" data-testid={`area-${a.id}`}>
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: a.bytes > 0 ? COLORS[shown.indexOf(a) % COLORS.length] : 'rgb(var(--ui-600))' }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{a.label}</div>
                    <div className="text-[11px] text-slate-400 truncate">{a.count !== undefined ? `${a.count.toLocaleString('de-DE')} ${a.unit ?? 'Dateien'} · ` : ''}{a.hint}</div>
                  </div>
                  <div className="text-sm tabular-nums shrink-0">{fmtBytes(a.bytes)}</div>
                  {a.id === 'exports' && a.bytes > 0 && <button className="opt !text-xs shrink-0" disabled={busy} data-testid="clear-exports" onClick={() => act(async () => `${fmtBytes(await clearExports())} freigegeben`)}>Löschen</button>}
                  {a.id === 'versions' && (a.count ?? 0) > 0 && <button className="opt !text-xs shrink-0" disabled={busy} data-testid="prune-versions" onClick={() => act(async () => `${await pruneVersions(3)} alte Sicherungsstände gelöscht`)}>Aufräumen</button>}
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">Größere Mediathek-Pakete entfernst du unter <b>Medienbibliothek → Verwalten</b>. Tipp: Das iPhone zeigt den Gesamtverbrauch unter Einstellungen → Allgemein → iPhone-Speicher → Safari.</p>
          </>
        )}
      </div>
    </Modal>
  );
}
