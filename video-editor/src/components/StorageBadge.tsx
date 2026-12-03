import { useEffect, useState } from 'react';
import { storageInfo, fmtBytes, requestPersist, type StorageInfo } from '../storage/persist';
import { onSwState, type SwState } from '../pwa';
import Modal from './Modal';

export default function StorageBadge({ compact = false }: { compact?: boolean }) {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [sw, setSw] = useState<SwState>({ offlineReady: false, needRefresh: false });
  const [help, setHelp] = useState(false);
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
        className={`chip ${info.persisted ? '!bg-ok/20 !text-ok' : '!bg-warn/20 !text-warn'}`}
        title="Dauerhafter Speicher verhindert, dass Safari Daten automatisch löscht"
        onClick={async () => { const ok = await requestPersist(); refresh(); setHelp(true); void ok; }} data-testid="storage-persist"
      >
        {info.persisted ? '🔒 dauerhaft' : '⚠️ nicht dauerhaft'}
      </button>
      <span className={`chip ${sw.offlineReady ? '!bg-ok/20 !text-ok' : ''}`}>{sw.offlineReady ? '✈️ offline bereit' : '⏳ Offline-Cache …'}</span>
      {help && <StorageHelp info={info} onClose={() => setHelp(false)} />}
    </div>
  );
}

/** So bekommst du mehr (und sicheren) Speicher für Medien */
function StorageHelp({ info, onClose }: { info: StorageInfo; onClose: () => void }) {
  return (
    <Modal title="💾 Mehr Platz für Medien" onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm" data-testid="storage-help">
        <p>{info.persisted ? <>✅ Der Speicher ist <b>dauerhaft</b> – das iPad löscht deine Medien nicht von selbst.</> : <>⚠️ Der Speicher ist noch <b>nicht dauerhaft</b>. Bei sehr wenig freiem Platz dürfte Safari Medien entfernen.</>}</p>
        <p>Platz für easyCut gerade: <b>{fmtBytes(Math.max(0, info.quota - info.usage))}</b> frei von {fmtBytes(info.quota)}. Wie viel möglich ist, entscheidet iPadOS nach dem freien Speicher deines Geräts.</p>
        <ol className="list-decimal pl-5 flex flex-col gap-1.5 text-slate-300">
          <li><b>Als App installieren:</b> In Safari auf <b>Teilen → Zum Home-Bildschirm</b>. Installiert bekommt easyCut deutlich mehr Platz und dauerhaften Speicher.</li>
          <li><b>Platz auf dem iPad schaffen:</b> Einstellungen → Allgemein → iPad-Speicher. Je mehr dort frei ist, desto mehr darf easyCut speichern.</li>
          <li><b>Aufräumen in easyCut:</b> Einstellungen → „Was belegt wie viel Platz?“ – alte Export-Kopien und Sicherungsstände löschen.</li>
          <li><b>Sichern:</b> Data Center → Sicherung → Sicherung als ZIP in die Dateien-App. So kannst du Pakete auch auslagern und später wieder importieren.</li>
        </ol>
        <button className="btn-primary self-end" onClick={onClose}>Verstanden</button>
      </div>
    </Modal>
  );
}
