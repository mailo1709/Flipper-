import { useEffect, useState } from 'react';
import { onSwState, applyUpdate, type SwState } from '../pwa';
import { saveNow } from '../store/projectStore';

/** Hinweis „Update verfügbar“, sobald ein neuer Service Worker bereitsteht */
export default function UpdateBanner() {
  const [s, setS] = useState<SwState>({ offlineReady: false, needRefresh: false });
  const [hidden, setHidden] = useState(false);
  useEffect(() => { const off = onSwState(setS); return () => { off(); }; }, []);
  if (!s.needRefresh || hidden) return null;
  return (
    <div className="fixed inset-x-2 z-[90] mx-auto max-w-md panel shadow-2xl p-3 flex items-center gap-3" style={{ top: 'calc(env(safe-area-inset-top) + 8px)' }} data-testid="update-banner">
      <span className="text-2xl">⬆️</span>
      <div className="flex-1 text-sm"><b>Update verfügbar</b><div className="text-xs text-slate-400">Deine Projekte bleiben erhalten.</div></div>
      <button className="opt" onClick={() => setHidden(true)}>Später</button>
      <button className="opt-on" onClick={async () => { await saveNow().catch(() => {}); applyUpdate(); }} data-testid="update-apply">Neu laden</button>
    </div>
  );
}
