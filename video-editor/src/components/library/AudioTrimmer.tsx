// Ausschnitt eines Songs/Sounds/Videotons wählen und als eigenes Element speichern
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import Modal from '../Modal';
import type { Asset } from '../../types';
import { db } from '../../db/db';
import { useLive } from '../../hooks/useLive';
import { fileUrl } from '../../storage/files';
import { extractAudio } from '../../library/audioTools';
import { addAsset } from '../../store/actions';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { setAssetActionHandler } from './assetActions';
import { fmtTime } from '../format';

export const useTrimmer = create<{ asset: Asset | null }>(() => ({ asset: null }));
setAssetActionHandler((a) => { if (a.kind === 'audio' || a.kind === 'video') useTrimmer.setState({ asset: a }); });

export default function AudioTrimmer() {
  const a = useTrimmer((s) => s.asset);
  if (!a) return null;
  return <TrimmerInner a={a} onClose={() => useTrimmer.setState({ asset: null })} />;
}

function TrimmerInner({ a, onClose }: { a: Asset; onClose: () => void }) {
  const peaks = useLive(() => db.peaks.get(a.id).then((r) => r?.peaks), [a.id], undefined as number[] | undefined);
  const [dur, setDur] = useState(a.duration ?? 0);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(a.duration ?? 0);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(`${a.title} – Ausschnitt`);
  const el = useRef<HTMLAudioElement | null>(null);
  const [pos, setPos] = useState(0);

  useEffect(() => {
    const au = new Audio();
    el.current = au;
    fileUrl(a.path).then((u) => { au.src = u; });
    au.onloadedmetadata = () => { if (!a.duration && isFinite(au.duration)) { setDur(au.duration); setTo(au.duration); } };
    const iv = setInterval(() => { setPos(au.currentTime); if (au.currentTime >= toRef.current) au.pause(); }, 50);
    return () => { clearInterval(iv); au.pause(); };
  }, [a]);
  const toRef = useRef(to);
  toRef.current = to;

  const play = () => { const au = el.current!; au.currentTime = from; au.play().catch(() => {}); };
  const save = async (category: 'sfx' | 'music' | 'user', insert = false) => {
    setBusy(true);
    try {
      const na = await extractAudio(a, { from, to, title, category, sub: category === 'user' ? 'ton' : 'eigene' });
      toast(`Gespeichert: ${na.title}`, 'ok');
      if (insert && useProject.getState().project) addAsset(na);
      onClose();
    } catch (e: any) { toast(e.message, 'error'); }
    setBusy(false);
  };
  const n = peaks?.length ?? 0;
  return (
    <Modal title={a.kind === 'video' ? '🔊 Ton aus Video' : '✂︎ Ausschnitt speichern'} onClose={busy ? undefined : onClose}>
      <div className="flex flex-col gap-4" data-testid="trimmer">
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titel" />
        <div className="relative h-20 rounded-lg bg-ink-900 overflow-hidden">
          {n > 0 && (
            <svg viewBox={`0 0 ${n} 20`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
              {peaks!.map((p, i) => { const t = (i / n) * dur; return <rect key={i} x={i} width={0.8} y={10 - p * 9} height={Math.max(0.4, p * 18)} fill={t >= from && t <= to ? 'rgb(var(--accent))' : 'rgb(var(--ui-500))'} />; })}
            </svg>
          )}
          {dur > 0 && <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${(pos / dur) * 100}%` }} />}
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label>Start {fmtTime(from, true)}<input type="range" min={0} max={dur} step={0.05} value={from} onChange={(e) => setFrom(Math.min(+e.target.value, to - 0.1))} /></label>
          <label>Ende {fmtTime(to, true)}<input type="range" min={0} max={dur} step={0.05} value={to} onChange={(e) => setTo(Math.max(+e.target.value, from + 0.1))} /></label>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button className="opt" onClick={play}>▶ Ausschnitt anhören ({(to - from).toFixed(1)} s)</button>
          <button className="opt" onClick={() => el.current?.pause()}>■</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="opt-on" disabled={busy} onClick={() => save('sfx')} data-testid="trim-save-sfx">💥 Als Sound</button>
          <button className="opt-on" disabled={busy} onClick={() => save('music')}>🎵 Als Song</button>
          {useProject.getState().project && <button className="opt col-span-2" disabled={busy} onClick={() => save('sfx', true)}>＋ Speichern & in Projekt einfügen</button>}
        </div>
        {busy && <div className="text-sm text-accent">Speichere …</div>}
      </div>
    </Modal>
  );
}
