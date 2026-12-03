// Multicam: 2–4 Kamera-Winkel per Ton synchronisieren und beim Abspielen durch Antippen schneiden
import { useEffect, useMemo, useRef, useState } from 'react';
import Modal from './Modal';
import { useProject, projectDuration } from '../store/projectStore';
import { toast, useUI } from '../store/uiStore';
import { getAsset } from '../engine/assets';
import { decodeAudio } from '../engine/audioContext';
import { readFile, fileUrl } from '../storage/files';
import { insertMain } from '../timeline/logic';
import { envelope, syncOffsets, autoCuts, buildMulticam, normalizeCuts, type Angle, type Cut } from '../library/multicamCore';
import { fmtTime } from './format';

const COLORS = ['#38bdf8', '#f472b6', '#facc15', '#4ade80'];

export default function MulticamModal({ onClose }: { onClose: () => void }) {
  const d = useProject((s) => s.project!.data);
  const selectedIds = useProject((s) => s.selectedIds);
  // Alle Videos im Projekt (je Datei einmal); vorausgewählt: markierte Clips
  const candidates = useMemo(() => {
    const seen = new Set<string>();
    return d.clips.filter((c) => getAsset(c.assetId)?.kind === 'video' && !seen.has(c.assetId!) && seen.add(c.assetId!)).map((c) => ({ assetId: c.assetId!, title: getAsset(c.assetId)!.title, duration: getAsset(c.assetId)!.duration ?? c.duration, clipIds: d.clips.filter((x) => x.assetId === c.assetId).map((x) => x.id) }));
  }, [d.clips]);
  const [picked, setPicked] = useState<string[]>(() => {
    const sel = candidates.filter((c) => c.clipIds.some((id) => selectedIds.includes(id))).map((c) => c.assetId);
    return (sel.length >= 2 ? sel : candidates.map((c) => c.assetId)).slice(0, 4);
  });
  const [angles, setAngles] = useState<Angle[] | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const envs = useRef<Float32Array[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [audioAngle, setAudioAngle] = useState(0);
  const [cuts, setCuts] = useState<Cut[]>([{ t: 0, angle: 0 }]);
  const [removeOrig, setRemoveOrig] = useState(true);

  const sync = async () => {
    setBusy('Ton wird verglichen …');
    try {
      const list: Angle[] = [];
      envs.current = [];
      for (const id of picked) {
        const a = getAsset(id)!;
        const buf = await decodeAudio(a.path, () => readFile(a.path));
        if (!buf) throw new Error(`„${a.title}“ hat keinen Ton – Synchronisieren per Ton geht nur mit Ton`);
        envs.current.push(envelope(buf.getChannelData(0), buf.sampleRate));
        list.push({ assetId: id, offset: 0, duration: a.duration ?? buf.duration });
      }
      const r = syncOffsets(envs.current);
      r.offsets.forEach((o, i) => { list[i].offset = Math.round(o * 1000) / 1000; });
      setAngles(list); setScores(r.scores);
      setCuts([{ t: 0, angle: 0 }]);
      toast('Kameras synchronisiert', 'ok');
    } catch (e: any) { toast(String(e?.message || e), 'error'); }
    setBusy(null);
  };

  const finish = () => {
    if (!angles) return;
    const st = useProject.getState();
    const at = projectDuration({ ...st.project!.data, clips: st.project!.data.clips.filter((c) => c.track === 'video' && !(removeOrig && picked.includes(c.assetId!))) });
    const { video, audio } = buildMulticam(angles, cuts, audioAngle, at);
    st.commit((x) => {
      if (removeOrig) x.clips = x.clips.filter((c) => !(picked.includes(c.assetId!) && (c.track === 'video' || c.track === 'overlay')));
      for (const c of video) insertMain(x, c, c.start);
      x.clips.push(audio);
    });
    st.setTime(at);
    toast(`Multicam-Schnitt eingefügt: ${video.length} Schnitte`, 'ok');
    useUI.getState().setPanel(null);
    onClose();
  };

  return (
    <Modal title="Multicam" onClose={onClose} wide>
      <div className="flex flex-col gap-3" data-testid="multicam">
        {!angles ? (
          <>
            <p className="text-sm text-slate-300">Wähle 2–4 Videos derselben Szene (z. B. zwei Handys gleichzeitig gefilmt). easyCut gleicht sie am <b>Ton</b> automatisch ab.</p>
            {candidates.length < 2 && <p className="text-sm text-warn">Füge zuerst mindestens zwei Videos ins Projekt ein.</p>}
            <div className="flex flex-col gap-1.5">
              {candidates.map((c) => {
                const on = picked.includes(c.assetId);
                return (
                  <button key={c.assetId} className={`flex items-center gap-3 rounded-xl px-3 min-h-[48px] text-left ${on ? 'bg-ink-600 ring-1 ring-accent' : 'bg-ink-700'}`} data-testid="mc-pick"
                    onClick={() => setPicked(on ? picked.filter((x) => x !== c.assetId) : picked.length < 4 ? [...picked, c.assetId] : picked)}>
                    <span className={`w-5 h-5 rounded border-2 grid place-items-center text-xs ${on ? 'bg-accent text-ink-950 border-accent' : 'border-ink-500'}`}>{on ? '✓' : ''}</span>
                    <span className="flex-1 truncate text-sm">{c.title}</span><span className="text-xs text-slate-400">{fmtTime(c.duration)}</span>
                  </button>
                );
              })}
            </div>
            <button className="btn-primary !py-3" disabled={picked.length < 2 || !!busy} onClick={sync} data-testid="mc-sync">{busy ?? `${picked.length} Kameras per Ton synchronisieren`}</button>
          </>
        ) : (
          <Cutter angles={angles} scores={scores} setAngles={setAngles} cuts={cuts} setCuts={setCuts} audioAngle={audioAngle} setAudioAngle={setAudioAngle}
            onAuto={() => setCuts(autoCuts(envs.current, angles))} />
        )}
        {angles && (
          <div className="flex flex-wrap items-center gap-2 justify-between border-t border-ink-600 pt-3">
            <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" className="w-5 h-5" checked={removeOrig} onChange={(e) => setRemoveOrig(e.target.checked)} /> Einzelne Ausgangs-Clips entfernen</label>
            <div className="flex gap-2">
              <button className="opt" onClick={() => setAngles(null)}>Zurück</button>
              <button className="btn-primary !px-5" onClick={finish} data-testid="mc-done">Schnitt übernehmen</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Schneiden: alle Winkel gleichzeitig abspielen, Antippen (oder Taste 1–4) wechselt den Winkel ab jetzt */
function Cutter({ angles, scores, setAngles, cuts, setCuts, audioAngle, setAudioAngle, onAuto }: {
  angles: Angle[]; scores: number[]; setAngles: (a: Angle[]) => void; cuts: Cut[]; setCuts: (c: Cut[]) => void; audioAngle: number; setAudioAngle: (n: number) => void; onAuto: () => void;
}) {
  const end = angles[0].duration;
  const vids = useRef<(HTMLVideoElement | null)[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const clock = useRef<{ t0: number; at: number } | null>(null);
  useEffect(() => { Promise.all(angles.map((a) => fileUrl(getAsset(a.assetId)!.path))).then(setUrls); }, [angles]);
  const seekAll = (tt: number) => vids.current.forEach((v, i) => { if (v) { const s = tt + angles[i].offset; v.currentTime = Math.max(0, Math.min(angles[i].duration - 0.05, s)); } });
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const c = clock.current!;
      const now = c.at + (performance.now() - c.t0) / 1000;
      if (now >= end) { setPlaying(false); return; }
      setT(now);
      vids.current.forEach((v, i) => {
        if (!v) return;
        const want = now + angles[i].offset;
        const inside = want >= 0 && want < angles[i].duration;
        if (!inside) { if (!v.paused) v.pause(); return; }
        if (v.paused) { v.currentTime = want; v.play().catch(() => {}); }
        else if (Math.abs(v.currentTime - want) > 0.25) v.currentTime = want; // Abdriften korrigieren
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); vids.current.forEach((v) => v?.pause()); };
  }, [playing]); // eslint-disable-line
  const toggle = () => { if (playing) setPlaying(false); else { clock.current = { t0: performance.now(), at: t >= end - 0.1 ? 0 : t }; setPlaying(true); } };
  const active = [...normalizeCuts(cuts, end)].reverse().find((c) => c.t <= t + 1e-3)?.angle ?? 0;
  const cutTo = (w: number) => {
    if (w >= angles.length) return;
    setCuts(normalizeCuts([...cuts.filter((c) => Math.abs(c.t - t) > 0.05), { t, angle: w }], end));
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (/^[1-4]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); cutTo(+e.key - 1); }
      else if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggle(); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });
  const cs = normalizeCuts(cuts, end);
  return (
    <div className="flex flex-col gap-3">
      <div className={`grid gap-2 ${angles.length > 2 ? 'grid-cols-2' : 'grid-cols-2'}`}>
        {angles.map((a, i) => (
          <button key={a.assetId} className={`relative rounded-lg overflow-hidden bg-black aspect-video ${active === i ? 'ring-4' : 'ring-1 ring-ink-600'}`} style={{ ['--tw-ring-color' as any]: active === i ? COLORS[i] : undefined }}
            onClick={() => cutTo(i)} data-testid={`mc-angle-${i}`}>
            {urls[i] && <video ref={(el) => { vids.current[i] = el; }} src={urls[i]} muted={i !== audioAngle} playsInline preload="auto" className="w-full h-full object-contain pointer-events-none"
              onLoadedData={(e) => { const v = e.currentTarget; v.currentTime = Math.max(0, t + a.offset); }} />}
            <span className="absolute top-1 left-1 text-[11px] font-bold px-1.5 rounded" style={{ background: COLORS[i], color: '#000' }}>{i + 1}</span>
            {i > 0 && <span className="absolute bottom-1 left-1 text-[10px] px-1 rounded bg-black/70">{a.offset >= 0 ? '+' : ''}{a.offset.toFixed(2)} s · {Math.round((scores[i] ?? 0) * 100)} %</span>}
          </button>
        ))}
      </div>
      {/* Schnitt-Leiste */}
      <div className="relative h-6 rounded bg-ink-900 overflow-hidden" data-testid="mc-bar"
        onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); const tt = ((e.clientX - r.left) / r.width) * end; setT(tt); seekAll(tt); if (playing) clock.current = { t0: performance.now(), at: tt }; }}>
        {cs.map((c, i) => <div key={i} className="absolute top-0 bottom-0" style={{ left: `${(c.t / end) * 100}%`, width: `${(((cs[i + 1]?.t ?? end) - c.t) / end) * 100}%`, background: COLORS[c.angle] + 'aa' }} />)}
        <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${(t / end) * 100}%` }} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary !px-5" onClick={toggle} data-testid="mc-play">{playing ? '⏸ Pause' : '▶ Abspielen & schneiden'}</button>
        <span className="text-xs tabular-nums text-slate-400">{fmtTime(t)} / {fmtTime(end)} · {cs.length} Schnitte</span>
        <button className="opt !min-h-[40px] !text-xs ml-auto" onClick={onAuto} data-testid="mc-auto">✨ Automatisch: wer spricht</button>
        <button className="opt !min-h-[40px] !text-xs" onClick={() => setCuts([{ t: 0, angle: active }])}>Schnitte löschen</button>
      </div>
      <p className="text-[11px] text-slate-500">Beim Abspielen auf ein Bild tippen (oder Taste 1–4) = ab hier diese Kamera. Leertaste = Pause.</p>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-400">Ton von Kamera</span>
        {angles.map((_, i) => <button key={i} className={audioAngle === i ? 'opt-on !min-h-[34px] !text-xs' : 'opt !min-h-[34px] !text-xs'} onClick={() => setAudioAngle(i)} data-testid={`mc-audio-${i}`}>{i + 1}</button>)}
        <span className="text-slate-400 ml-3">Feinabgleich</span>
        {angles.slice(1).map((a, j) => (
          <span key={a.assetId} className="inline-flex items-center gap-1">
            <b style={{ color: COLORS[j + 1] }}>{j + 2}</b>
            <button className="opt !min-h-[32px] !min-w-[32px] !px-1 !text-xs" onClick={() => setAngles(angles.map((x, k) => (k === j + 1 ? { ...x, offset: Math.round((x.offset - 1 / 30) * 1000) / 1000 } : x)))}>−</button>
            <button className="opt !min-h-[32px] !min-w-[32px] !px-1 !text-xs" onClick={() => setAngles(angles.map((x, k) => (k === j + 1 ? { ...x, offset: Math.round((x.offset + 1 / 30) * 1000) / 1000 } : x)))}>+</button>
          </span>
        ))}
      </div>
    </div>
  );
}
