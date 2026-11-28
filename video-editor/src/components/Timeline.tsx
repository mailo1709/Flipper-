import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useProject, projectDuration } from '../store/projectStore';
import { TRACKS, type Clip, type TrackKind } from '../types';
import { getAsset, loadAssets } from '../engine/assets';
import { useFileUrl } from '../hooks/useFileUrl';
import { packMainTrack, maxDurationFor, splitAtPlayhead, deleteSelected, duplicateSelected } from '../store/actions';
import { seek } from '../engine/player';
import { useUI } from '../store/uiStore';
import { fmtTime } from './format';
import { TRANSITIONS } from '../engine/effects';

const HEADER_W = 76;
const RULER_H = 26;
const laneH = (k: TrackKind) => (k === 'video' ? 56 : 38);
const AUDIO_TRACKS: TrackKind[] = ['voice', 'music', 'sfx'];
const VISUAL_TRACKS: TrackKind[] = ['video', 'overlay'];

function lanesFor(clips: Clip[]): Map<string, number> {
  const ends: number[] = [];
  const out = new Map<string, number>();
  for (const c of [...clips].sort((a, b) => a.start - b.start)) {
    let l = ends.findIndex((e) => e <= c.start + 0.001);
    if (l < 0) { l = ends.length; ends.push(0); }
    ends[l] = c.start + c.duration;
    out.set(c.id, l);
  }
  return out;
}

type Drag =
  | { mode: 'move' | 'trimL' | 'trimR'; id: string; x: number; y: number; orig: Clip; started: boolean }
  | { mode: 'scrub' };

export default function Timeline() {
  const project = useProject((s) => s.project);
  const zoom = useProject((s) => s.zoom);
  const time = useProject((s) => s.time);
  const selectedId = useProject((s) => s.selectedId);
  const playing = useProject((s) => s.playing);
  const canUndo = useProject((s) => s.past.length > 0);
  const canRedo = useProject((s) => s.future.length > 0);
  const setModal = useUI((s) => s.setModal);
  const setLibraryTab = useUI((s) => s.setLibraryTab);
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [, force] = useState(0);
  const clips = project?.data.clips ?? [];
  const dur = project ? projectDuration(project.data) : 0;

  useEffect(() => { loadAssets(clips.map((c) => c.assetId)).then(() => force((x) => x + 1)); }, [clips]);

  const lanes = useMemo(() => {
    const m: Record<string, { lanes: Map<string, number>; count: number }> = {};
    for (const t of TRACKS) {
      const cs = clips.filter((c) => c.track === t.kind);
      const l = t.kind === 'video' ? new Map(cs.map((c) => [c.id, 0])) : lanesFor(cs);
      m[t.kind] = { lanes: l, count: Math.max(1, ...[...l.values()].map((v) => v + 1)) };
    }
    return m;
  }, [clips]);

  const viewW = scrollRef.current?.clientWidth ?? 800;
  const totalW = Math.max(dur + 8, (viewW - HEADER_W) / zoom) * zoom + HEADER_W + 200;

  // Abspielkopf beim Abspielen sichtbar halten
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !playing) return;
    const x = HEADER_W + time * zoom;
    if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft + HEADER_W) el.scrollLeft = x - HEADER_W - 40;
  }, [time, playing, zoom]);

  // Pinch-Zoom (Safari-Gesten) und Strg+Mausrad
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let base = zoom;
    const gs = (e: any) => { e.preventDefault(); base = useProject.getState().zoom; };
    const gc = (e: any) => { e.preventDefault(); useProject.getState().setZoom(base * e.scale); };
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); const s = useProject.getState(); s.setZoom(s.zoom * (e.deltaY < 0 ? 1.1 : 0.9)); } };
    el.addEventListener('gesturestart', gs as any);
    el.addEventListener('gesturechange', gc as any);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('gesturestart', gs as any); el.removeEventListener('gesturechange', gc as any); el.removeEventListener('wheel', wheel); };
  }, []); // eslint-disable-line

  const xToTime = (clientX: number) => {
    const el = scrollRef.current!;
    const r = el.getBoundingClientRect();
    return Math.max(0, (clientX - r.left + el.scrollLeft - HEADER_W) / zoom);
  };

  const snapPoints = (exclude: string) => {
    const pts = [0, useProject.getState().time];
    for (const c of clips) if (c.id !== exclude) pts.push(c.start, c.start + c.duration);
    return pts;
  };
  const snap = (t: number, pts: number[]) => {
    let best = t, bd = 10 / zoom;
    for (const p of pts) { const d = Math.abs(p - t); if (d < bd) { bd = d; best = p; } }
    return best;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button > 0) return;
    const target = e.target as HTMLElement;
    const clipEl = target.closest('[data-clip]') as HTMLElement | null;
    if (target.closest('[data-ruler]')) {
      drag.current = { mode: 'scrub' };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      seek(xToTime(e.clientX));
      return;
    }
    if (clipEl) {
      const id = clipEl.dataset.clip!;
      const c = clips.find((x) => x.id === id);
      if (!c) return;
      useProject.getState().select(id);
      useUI.getState().setSide('inspector'); // im Hochformat: Bearbeiten-Ansicht zeigen
      const handle = target.dataset.handle;
      drag.current = { mode: handle === 'l' ? 'trimL' : handle === 'r' ? 'trimR' : 'move', id, x: e.clientX, y: e.clientY, orig: { ...c }, started: false };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    if (target.closest('[data-row]')) useProject.getState().select(null);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === 'scrub') { useProject.getState().setTime(xToTime(e.clientX)); return; }
    const dx = e.clientX - d.x;
    if (!d.started) {
      if (Math.abs(dx) < 6 && Math.abs(e.clientY - d.y) < 6) return;
      d.started = true;
      useProject.getState().beginGesture();
    }
    const dt = dx / zoom;
    const o = d.orig;
    const st = useProject.getState();
    const pts = snapPoints(o.id);
    st.live((data) => {
      const c = data.clips.find((x) => x.id === o.id);
      if (!c) return;
      if (d.mode === 'move') {
        let s = Math.max(0, o.start + dt);
        const s1 = snap(s, pts), s2 = snap(s + o.duration, pts) - o.duration;
        s = Math.abs(s1 - s) <= Math.abs(s2 - s) ? s1 : s2;
        c.start = Math.max(0, s);
        // Spurwechsel bei kompatiblen Spuren
        const row = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('[data-row]') as HTMLElement | null;
        const tk = row?.dataset.row as TrackKind | undefined;
        if (tk && tk !== c.track) {
          const a = getAsset(c.assetId);
          const ok = (AUDIO_TRACKS.includes(tk) && AUDIO_TRACKS.includes(c.track)) || (VISUAL_TRACKS.includes(tk) && VISUAL_TRACKS.includes(c.track) && a?.kind !== 'audio');
          if (ok) c.track = tk;
        }
      } else if (d.mode === 'trimL') {
        const minDt = c.assetId && getAsset(c.assetId)?.kind !== 'image' ? -o.inPoint / o.speed : -o.start;
        let ndt = Math.max(minDt, Math.min(o.duration - 0.1, dt));
        if (c.track !== 'video') { const sn = snap(o.start + ndt, pts); ndt = Math.max(minDt, Math.min(o.duration - 0.1, sn - o.start)); }
        c.start = c.track === 'video' ? o.start : o.start + ndt;
        c.inPoint = getAsset(c.assetId)?.kind === 'image' ? 0 : o.inPoint + ndt * o.speed;
        c.duration = o.duration - ndt;
      } else {
        let nd = o.duration + dt;
        if (c.track !== 'video') nd = snap(o.start + nd, pts) - o.start;
        c.duration = Math.max(0.1, Math.min(maxDurationFor({ ...o }), nd));
      }
    });
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.mode === 'scrub') { if (d?.mode === 'scrub') seek(useProject.getState().time); return; }
    if (d.started && (d.orig.track === 'video' || useProject.getState().project?.data.clips.find((c) => c.id === d.id)?.track === 'video')) {
      useProject.getState().live((data) => packMainTrack(data));
    }
  };

  const step = [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * zoom >= 64) ?? 120;
  const ticks: number[] = [];
  for (let t = 0; t * zoom < totalW; t += step) ticks.push(t);

  if (!project) return null;
  const sel = clips.find((c) => c.id === selectedId);

  return (
    <div className="flex flex-col h-full min-h-0 bg-ink-900 border-t border-ink-700">
      {/* Werkzeugleiste */}
      <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-ink-700 overflow-x-auto scroll-thin shrink-0">
        <button className="icon-btn" onClick={() => useProject.getState().undo()} disabled={!canUndo} title="Rückgängig (⌘Z)">↶</button>
        <button className="icon-btn" onClick={() => useProject.getState().redo()} disabled={!canRedo} title="Wiederholen (⇧⌘Z)">↷</button>
        <div className="w-px h-6 bg-ink-600 mx-1" />
        <button className="btn" onClick={splitAtPlayhead} title="Teilen (S / ⌘B)" data-testid="split">✂︎ Teilen</button>
        <button className="btn" onClick={duplicateSelected} disabled={!sel} title="Duplizieren (⌘D)">⧉</button>
        <button className="btn" onClick={deleteSelected} disabled={!sel} title="Löschen (⌫)" data-testid="delete">🗑</button>
        <div className="w-px h-6 bg-ink-600 mx-1" />
        <button className="btn !bg-amber-500/20 !text-amber-300" onClick={() => setModal('record')} data-testid="record">🎙️ Voiceover</button>
        <button className="btn" onClick={() => setLibraryTab('text')}>T Text</button>
        <div className="flex-1" />
        <button className="icon-btn" onClick={() => useProject.getState().setZoom(zoom / 1.4)} title="Herauszoomen (−)">−</button>
        <input type="range" min={8} max={400} value={zoom} onChange={(e) => useProject.getState().setZoom(+e.target.value)} className="!w-28" />
        <button className="icon-btn" onClick={() => useProject.getState().setZoom(zoom * 1.4)} title="Hineinzoomen (+)">＋</button>
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-auto scroll-thin relative" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} data-testid="timeline">
        <div style={{ width: totalW, position: 'relative' }}>
          {/* Lineal */}
          <div data-ruler className="sticky top-0 z-20 bg-ink-900/95 border-b border-ink-700 touch-none" style={{ height: RULER_H, paddingLeft: HEADER_W }}>
            <div className="relative h-full">
              {ticks.map((t) => (
                <div key={t} className="absolute top-0 h-full border-l border-ink-600 text-[10px] text-slate-500 pl-1" style={{ left: t * zoom }}>{fmtTime(t)}{step < 1 && t % 1 ? '.5' : ''}</div>
              ))}
            </div>
          </div>
          {/* Spuren */}
          {TRACKS.map((tr) => {
            const L = lanes[tr.kind];
            const h = L.count * laneH(tr.kind) + 6;
            return (
              <div key={tr.kind} className="flex border-b border-ink-800" style={{ height: h }}>
                <div className="sticky left-0 z-10 bg-ink-800 border-r border-ink-700 flex flex-col justify-center px-2 text-[11px] font-semibold shrink-0" style={{ width: HEADER_W, color: tr.color }}>
                  {tr.label}
                  {tr.kind === 'voice' && <button className="mt-1 chip !px-2 !text-[10px] !bg-amber-500/20 !text-amber-300" onClick={() => setModal('record')}>● Aufn.</button>}
                  {tr.kind === 'video' && <button className="mt-1 chip !px-2 !text-[10px]" onClick={() => setLibraryTab('user')}>＋ Medien</button>}
                </div>
                <div data-row={tr.kind} className="relative flex-1">
                  {clips.filter((c) => c.track === tr.kind).map((c) => (
                    <ClipView key={c.id} c={c} zoom={zoom} lane={L.lanes.get(c.id) ?? 0} h={laneH(tr.kind)} color={tr.color} selected={c.id === selectedId} />
                  ))}
                </div>
              </div>
            );
          })}
          {/* Videoende: Musik dahinter wird abgeschnitten */}
          {dur > 0 && (
            <div className="absolute top-0 bottom-0 z-[5] pointer-events-none bg-black/45 border-l-2 border-dashed border-hot/70" style={{ left: HEADER_W + dur * zoom, right: 0 }}>
              <span className="absolute top-7 left-1 text-[10px] text-hot/90 font-semibold whitespace-nowrap">Videoende</span>
            </div>
          )}
          {/* Abspielkopf */}
          <div className="absolute top-0 bottom-0 z-30 pointer-events-none" style={{ left: HEADER_W + time * zoom }}>
            <div className="w-0.5 h-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]" />
            <div className="absolute -top-0 -left-[6px] w-3.5 h-3.5 bg-white rotate-45 rounded-sm" />
          </div>
        </div>
      </div>
    </div>
  );
}

const ClipView = memo(function ClipView({ c, zoom, lane, h, color, selected }: { c: Clip; zoom: number; lane: number; h: number; color: string; selected: boolean }) {
  const a = getAsset(c.assetId);
  const thumb = useFileUrl(a?.thumbPath ?? (a?.kind === 'image' ? a.path : undefined));
  const w = Math.max(6, c.duration * zoom);
  const tr = c.transitionIn ? TRANSITIONS.find((t) => t.type === c.transitionIn!.type) : null;
  const isAudio = c.track === 'voice' || c.track === 'music' || c.track === 'sfx';
  return (
    <div data-clip={c.id} data-testid={`clip-${c.track}`}
      className={`absolute rounded-md overflow-hidden touch-none ${selected ? 'ring-2 ring-white z-10' : 'ring-1 ring-black/40'}`}
      style={{ left: c.start * zoom, width: w, top: 3 + lane * h, height: h - 4, background: color + '33', borderLeft: `3px solid ${color}` }}>
      {thumb && (c.track === 'video' || c.track === 'overlay') && (
        <div className="absolute inset-0 opacity-70 pointer-events-none" style={{ backgroundImage: `url(${thumb})`, backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x' }} />
      )}
      {isAudio && a?.peaks && <ClipWave c={c} peaks={a.peaks} dur={a.duration ?? c.duration} color={color} />}
      <div className="absolute inset-x-1 top-0.5 text-[10px] font-semibold truncate pointer-events-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
        {c.text ? '𝐓 ' + c.text.content : a?.title ?? '(fehlt)'}
        {c.speed !== 1 && <span className="ml-1 text-amber-300">{c.speed}×</span>}
      </div>
      {c.fadeIn > 0 && <div className="absolute left-0 top-0 bottom-0 pointer-events-none" style={{ width: c.fadeIn * zoom, background: 'linear-gradient(to right, rgba(0,0,0,0.6), transparent)' }} />}
      {c.fadeOut > 0 && <div className="absolute right-0 top-0 bottom-0 pointer-events-none" style={{ width: c.fadeOut * zoom, background: 'linear-gradient(to left, rgba(0,0,0,0.6), transparent)' }} />}
      {tr && <div className="absolute left-0 bottom-0.5 text-[11px] bg-white text-ink-950 rounded px-1 pointer-events-none" title={tr.label}>{tr.icon}</div>}
      {selected && (
        <>
          <div data-handle="l" className="absolute left-0 top-0 bottom-0 w-4 bg-white/90 rounded-l grid place-items-center text-ink-950 text-[10px]">❮</div>
          <div data-handle="r" className="absolute right-0 top-0 bottom-0 w-4 bg-white/90 rounded-r grid place-items-center text-ink-950 text-[10px]">❯</div>
        </>
      )}
    </div>
  );
});

function ClipWave({ c, peaks, dur, color }: { c: Clip; peaks: number[]; dur: number; color: string }) {
  const n = peaks.length;
  const from = Math.floor((c.inPoint / dur) * n);
  const to = Math.min(n, Math.ceil(((c.inPoint + c.duration * c.speed) / dur) * n));
  const slice = peaks.slice(from, Math.max(from + 1, to));
  return (
    <svg viewBox={`0 0 ${slice.length} 20`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none opacity-80">
      {slice.map((p, i) => <rect key={i} x={i} width={0.8} y={10 - p * 9 * c.volume} height={Math.max(0.4, p * 18 * c.volume)} fill={color} />)}
    </svg>
  );
}

