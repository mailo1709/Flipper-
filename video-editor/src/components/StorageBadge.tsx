import { useEffect, useState } from 'react';
import { storageInfo, fmtBytes, requestPersist, type StorageInfo } from '../storage/persist';
import { onSwState, type SwState } from '../pwa';

export default function StorageBadge({ compact = false }: { compact?: boolean }) {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [sw, setSw] = useState<SwState>({ offlineReady: false, needRefresh: false });
  const refresh = () => storageInfo().then(setInfo);
  useEffect(() => {
    refresh();
    const iv = setInterval(refresh, 15000);
    const off = onSwState(setSw);
    return () => { clearInterval(iv); off(); };
  }, []);
  if (!info) return null;
  const free = Math.max(0, info.quota - info.usage);
  const pct = info.quota ? Math.min(100, (info.usage / info.quota) * 100) : 0;
  return (
    <div className={`flex flex-wrap items-center gap-2 text-xs ${compact ? '' : 'panel px-3 py-2'}`}>
      <div className="flex flex-col gap-1 min-w-[140px]">
        <div className="flex justify-between gap-2 text-slate-300">
          <span>Frei: <b className="text-white">{fmtBytes(free)}</b></span>
          <span className="text-slate-500">belegt {fmtBytes(info.usage)}</span>
        </div>
        <div className="h-1.5 rounded bg-ink-600 overflow-hidden"><div className="h-full bg-accent" style={{ width: pct + '%' }} /></div>
      </div>
      <button
        className={`chip ${info.persisted ? '!bg-emerald-500/20 !text-emerald-300' : '!bg-amber-500/20 !text-amber-300'}`}
        title="Dauerhafter Speicher verhindert, dass Safari Daten automatisch löscht"
        onClick={async () => { await requestPersist(); refresh(); }}
      >
        {info.persisted ? '🔒 dauerhaft' : '⚠️ nicht dauerhaft'}
      </button>
      <span className={`chip ${sw.offlineReady ? '!bg-emerald-500/20 !text-emerald-300' : ''}`}>{sw.offlineReady ? '✈️ offline bereit' : '⏳ Offline-Cache …'}</span>
    </div>
  );
}
