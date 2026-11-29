// Touch-Timeline im CapCut-Stil: Abspielkopf fest in der Mitte, Wischen = Spulen.
// Tippen = auswählen · Griffe ziehen = kürzen · Long-Press = anheben & verschieben (loslassen ohne Bewegung = Menü)
// Zwei Finger = Zoom · Einrasten an Abspielkopf/Clipkanten mit Haptik.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useProject, projectDuration } from '../../store/projectStore';
import { useUI } from '../../store/uiStore';
import { TRACKS, type Clip, type TrackKind } from '../../types';
import { loadAssets } from '../../engine/assets';
import { sourceInfo } from '../../store/actions';
import { pause } from '../../engine/player';
import * as L from '../../timeline/logic';
import { haptic } from '../../ui/haptics';
import { fmtTime } from '../format';
import ClipView from './ClipView';

const RULER_H = 22;
const laneH = (k: TrackKind) => (k === 'video' ? 54 : 34);
const LONG_PRESS_MS = 380;

type Mode = 'pending' | 'move' | 'trimL' | 'trimR' | 'scrub';
interface Gesture {
  mode: Mode; id?: string; pointerId: number; x0: number; y0: number; grab: number; orig?: Clip; group?: Record<string, number>;
  moved: boolean; timer?: number; snapped: boolean; mouse: boolean;
}

export default function Timeline() {
  const project = useProject((s) => s.project);
  const zoom = useProject((s) => s.zoom);
  const time = useProject((s) => s.time);
  const selectedId = useProject((s) => s.selectedId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const g = useRef<Gesture | null>(null);
  /** Erwartete Scroll-Position nach programmatischem Setzen (Scroll-Events dazu ignorieren) */
  const expected = useRef<number | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [viewW, setViewW] = useState(390);
  const clips = project?.data.clips ?? [];
  const dur = project ? projectDuration(project.data) : 0;
  const pad = viewW / 2;

  useEffect(() => { loadAssets(clips.map((c) => c.assetId)); }, [clips]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Alle Spuren immer sichtbar (stabiles Layout beim Ziehen); leere Spuren schmal
  const visibleTracks = TRACKS;
  const hasClips = useMemo(() => new Set(clips.map((c) => c.track)), [clips]);
  const lanes = useMemo(() => {
    const m: Record<string, { lanes: Map<string, number>; count: number }> = {};
    for (const t of TRACKS) {
      const cs = clips.filter((c) => c.track === t.kind);
      const l = t.kind === 'video' ? new Map(cs.map((c) => [c.id, 0])) : L.assignLanes(cs);
      m[t.kind] = { lanes: l, count: Math.max(1, ...[...l.values()].map((v) => v + 1)) };
    }
    return m;
  }, [clips]);

  // Zeit → Scroll-Position (Abspielen, Zoomen, Tastatur)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const target = L.scrollFromTime(time, zoom);
    if (Math.abs(el.scrollLeft - target) > 0.5) {
      el.scrollLeft = target;
      expected.current = el.scrollLeft; // tatsächlicher (ggf. begrenzter) Wert
    }
  }, [time, zoom, viewW]);

  // Scrollen → Zeit (Wischen spult)
  const onScroll = () => {
    const el = scrollRef.current!;
    if (expected.current !== null && Math.abs(el.scrollLeft - expected.current) < 1) { expected.current = null; return; }
    expected.current = null;
    const st = useProject.getState();
    if (st.playing) pause();
    st.setTime(L.timeFromScroll(el.scrollLeft, st.zoom));
  };

  const timeAt = (clientX: number) => {
    const el = scrollRef.current!;
    const r = el.getBoundingClientRect();
    return (clientX - r.left + el.scrollLeft - pad) / useProject.getState().zoom;
  };

  // ── Zwei-Finger-Zoom + Scroll-Sperre während Ziehen (nicht-passive Touch-Listener) ──
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let pinch: { d0: number; z0: number } | null = null;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const ts = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinch = { d0: dist(e.touches), z0: useProject.getState().zoom };
        cancelPending();
      }
    };
    const tm = (e: TouchEvent) => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        useProject.getState().setZoom(L.clampZoom((pinch.z0 * dist(e.touches)) / pinch.d0));
        return;
      }
      const m = g.current?.mode;
      if (m === 'move' || m === 'trimL' || m === 'trimR') e.preventDefault();
    };
    const te = (e: TouchEvent) => { if (e.touches.length < 2) pinch = null; };
    const gs = (e: Event) => e.preventDefault(); // Safari: Seiten-Zoom verhindern
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const s = useProject.getState();
      s.setZoom(L.clampZoom(s.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    el.addEventListener('gesturestart', gs as any);
    el.addEventListener('gesturechange', gs as any);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', te);
      el.removeEventListener('gesturestart', gs as any);
      el.removeEventListener('gesturechange', gs as any);
      el.removeEventListener('wheel', wheel);
    };
  }, []);

  function cancelPending() {
    const cur = g.current;
    if (cur?.timer) clearTimeout(cur.timer);
    if (cur?.mode === 'pending') g.current = null;
  }

  const startDrag = (cur: Gesture, mode: 'move' | 'trimL' | 'trimR') => {
    cur.mode = mode;
    useProject.getState().beginGesture();
    if (mode === 'move') { setLifted(cur.id!); haptic('heavy'); }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button > 0 || g.current) return;
    const target = e.target as HTMLElement;
    const mouse = e.pointerType === 'mouse';
    if (mouse && target.closest('[data-ruler]')) {
      g.current = { mode: 'scrub', pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, grab: 0, moved: false, snapped: false, mouse };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      useProject.getState().setTime(Math.max(0, timeAt(e.clientX)));
      return;
    }
    const clipEl = target.closest('[data-clip]') as HTMLElement | null;
    if (!clipEl) return;
    const id = clipEl.dataset.clip!;
    const c = clips.find((x) => x.id === id);
    if (!c) return;
    const handle = target.dataset.handle;
    const cur: Gesture = { mode: 'pending', id, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, grab: timeAt(e.clientX) - c.start, orig: { ...c }, group: L.groupStarts(useProject.getState().project!.data, c), moved: false, snapped: false, mouse };
    g.current = cur;
    if (handle && id === selectedId) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      startDrag(cur, handle === 'l' ? 'trimL' : 'trimR');
      return;
    }
    if (!mouse) {
      cur.timer = window.setTimeout(() => {
        if (g.current === cur && cur.mode === 'pending') {
          useProject.getState().select(id);
          startDrag(cur, 'move');
        }
      }, LONG_PRESS_MS);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const cur = g.current;
    if (!cur || e.pointerId !== cur.pointerId) return;
    if (cur.mode === 'scrub') { useProject.getState().setTime(Math.max(0, timeAt(e.clientX))); return; }
    const dist = Math.hypot(e.clientX - cur.x0, e.clientY - cur.y0);
    if (cur.mode === 'pending') {
      if (dist < 8) return;
      if (cur.mouse) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        useProject.getState().select(cur.id!);
        startDrag(cur, 'move');
      } else { cancelPending(); return; } // Finger bewegt → normales Scrollen
    }
    if (dist >= 4) cur.moved = true;
    if (!cur.moved) return;
    const st = useProject.getState();
    const o = cur.orig!;
    const info = sourceInfo(o);
    const opts = { points: L.snapPoints(st.project!.data, st.time, o.id), tolerance: 12 / st.zoom, info };
    let snapped = false;
    st.live((d) => {
      if (cur.mode === 'move') {
        const row = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('[data-row]') as HTMLElement | null;
        snapped = L.moveClip(d, o.id, o, timeAt(e.clientX) - cur.grab - o.start, { ...opts, track: row?.dataset.row as TrackKind | undefined });
        if (cur.group) L.moveGroup(d, o.id, o.start, cur.group);
      } else if (cur.mode === 'trimL') {
        snapped = L.trimLeft(d, o.id, o, timeAt(e.clientX) - o.start, opts);
      } else if (cur.mode === 'trimR') {
        snapped = L.trimRight(d, o.id, o, timeAt(e.clientX) - (o.start + o.duration), opts);
      }
    });
    if (snapped && !cur.snapped) haptic('tick');
    cur.snapped = snapped;
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const cur = g.current;
    if (!cur || e.pointerId !== cur.pointerId) return;
    if (cur.timer) clearTimeout(cur.timer);
    g.current = null;
    setLifted(null);
    const st = useProject.getState();
    if (cur.mode === 'pending') {
      // Kurzes Tippen → auswählen / abwählen
      if (e.type === 'pointerup') {
        st.select(cur.id === st.selectedId ? null : cur.id!);
        haptic('tap');
      }
      return;
    }
    if (cur.mode === 'move' && !cur.moved) {
      // Long-Press ohne Bewegung → Kontextmenü
      useUI.getState().setMenuClip({ id: cur.id!, x: e.clientX, y: e.clientY, at: Date.now() });
      st.undoIfUnchanged();
      return;
    }
    if (!cur.moved) { st.undoIfUnchanged(); return; }
    st.live((d) => L.packMainTrack(d));
  };

  const onBackgroundTap = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('[data-clip]') && (e.target as HTMLElement).closest('[data-row]')) useProject.getState().select(null);
  };

  if (!project) return null;
  const step = L.rulerStep(zoom);
  const contentW = Math.max(dur + 4, time + 4, 10) * zoom;
  const ticks: number[] = [];
  for (let t = 0; t * zoom <= contentW; t += step) ticks.push(t);

  return (
    <div className="relative flex-1 min-h-0 bg-ink-950 select-none" data-testid="timeline-wrap">
      <div ref={scrollRef} onScroll={onScroll}
        className="absolute inset-0 overflow-x-auto overflow-y-auto scroll-thin overscroll-contain"
        style={{ touchAction: 'pan-x pan-y' }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onClick={onBackgroundTap} data-testid="timeline" data-zoom={zoom} data-time={time.toFixed(3)}>
        <div style={{ width: contentW + pad * 2, paddingLeft: pad, paddingRight: pad, position: 'relative' }}>
          <div data-ruler className="sticky top-0 z-20 bg-ink-950/95" style={{ height: RULER_H }}>
            {ticks.map((t) => (
              <div key={t} className="absolute top-0 h-full border-l border-ink-600 text-[10px] text-slate-500 pl-1 leading-[22px]" style={{ left: t * zoom }} data-tick={t}>
                {fmtTime(t)}{t % 1 ? '.5' : ''}
              </div>
            ))}
          </div>
          {visibleTracks.map((tr) => {
            const Ln = lanes[tr.kind];
            const h = !hasClips.has(tr.kind) && tr.kind !== 'video' ? 30 : Ln.count * laneH(tr.kind) + 6;
            return (
              <div key={tr.kind} data-row={tr.kind} className={`relative border-b border-ink-800 ${lifted ? 'bg-ink-900/60' : ''}`} style={{ height: h }}>
                <span className="sticky left-1 z-10 inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-ink-800/90 pointer-events-none" style={{ color: tr.color }}>{tr.label}</span>
                {clips.filter((c) => c.track === tr.kind).map((c) => (
                  <ClipView key={c.id} c={c} zoom={zoom} left={c.start * zoom} lane={Ln.lanes.get(c.id) ?? 0} h={laneH(tr.kind)} color={tr.color} selected={c.id === selectedId} lifted={c.id === lifted} />
                ))}
              </div>
            );
          })}
          {dur > 0 && (
            <div className="absolute top-0 bottom-0 z-[5] pointer-events-none border-l-2 border-dashed border-hot/70" style={{ left: pad + dur * zoom }} />
          )}
        </div>
      </div>
      {/* Fester Abspielkopf in der Mitte */}
      <div className="absolute top-0 bottom-0 left-1/2 -translate-x-px z-30 pointer-events-none">
        <div className="w-0.5 h-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]" />
      </div>
    </div>
  );
}
