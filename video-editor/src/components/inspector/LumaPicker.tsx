// Eigene Übergänge: Graustufen-Masken (vom Generator oder selbst importiert) als Übergang nutzen
import { useState } from 'react';
import type { Clip } from '../../types';
import { db } from '../../db/db';
import { useLive } from '../../hooks/useLive';
import { setTransition, updateClip } from '../../store/actions';
import { useFileUrl } from '../../hooks/useFileUrl';
import { Slider, pct } from './controls';
import { useUI } from '../../store/uiStore';

function Thumb({ path, title, on, onClick }: { path?: string; title: string; on: boolean; onClick: () => void }) {
  const url = useFileUrl(path);
  return (
    <button className={`rounded-lg overflow-hidden aspect-square bg-ink-950 ${on ? 'ring-2 ring-accent' : ''}`} onClick={onClick} title={title} data-testid="luma-thumb">
      {url ? <img src={url} className="w-full h-full object-cover" draggable={false} /> : <span className="text-[9px] text-slate-500 p-1 block">{title}</span>}
    </button>
  );
}

export default function LumaPicker({ c }: { c: Clip }) {
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(48);
  const list = useLive(async () => {
    const all = db.assets.where('category').equals('transition');
    const words = q.trim().toLowerCase();
    return (words ? all.filter((a) => a.search.includes(words)) : all).limit(limit).toArray();
  }, [q, limit], []);
  const total = useLive(() => db.assets.where('category').equals('transition').count(), [], 0);
  const tr = c.transitionIn;
  const isLuma = tr?.type === 'luma';
  if (!total) {
    return (
      <p className="text-xs text-slate-400 mt-2" data-testid="luma-empty">Eigene Übergänge: im <button className="underline text-accent" onClick={() => useUI.getState().setModal('downloads')}>Download-Center</button> unter „Selbst erzeugen“ über 800 Übergangs-Masken erstellen – ohne Internet.</p>
    );
  }
  return (
    <div className="flex flex-col gap-2 mt-3" data-testid="luma-picker">
      <div className="label">Eigene Übergänge ({total.toLocaleString('de-DE')})</div>
      <input className="field" placeholder="Suchen: Kreis, Herz, Tinte, Uhr, Wisch …" value={q} onChange={(e) => setQ(e.target.value)} data-testid="luma-search" />
      <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-56 overflow-y-auto scroll-thin">
        {list.map((a) => (
          <Thumb key={a.id} path={a.thumbPath} title={a.title} on={isLuma && tr?.mask === a.id}
            onClick={() => setTransition(c.id, { type: 'luma', mask: a.id, duration: tr?.duration ?? 0.8, ease: tr?.ease, softness: tr?.softness ?? 0.08, invert: tr?.invert })} />
        ))}
      </div>
      {list.length >= limit && <button className="opt self-start" onClick={() => setLimit(limit + 96)}>Mehr anzeigen</button>}
      {isLuma && (
        <div className="grid grid-cols-2 gap-3 items-center">
          <Slider value={tr!.softness ?? 0.08} min={0.005} max={0.4} step={0.005} onChange={(v, l) => updateClip(c.id, { transitionIn: { ...tr!, softness: v } }, l)} fmt={(v) => 'Kante ' + pct(v)} testid="luma-soft" />
          <button className={tr!.invert ? 'opt-on' : 'opt'} onClick={() => updateClip(c.id, { transitionIn: { ...tr!, invert: !tr!.invert } })} data-testid="luma-invert">⇄ Umkehren</button>
        </div>
      )}
    </div>
  );
}
