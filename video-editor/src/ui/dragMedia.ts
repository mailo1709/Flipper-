// Drag & Drop von Medien in die Timeline – eigene Zeiger-Logik (funktioniert mit Finger, Pencil, Maus und Trackpad)
import { create } from 'zustand';
import type { Asset, TrackKind } from '../types';
import { addAsset, trackForAsset } from '../store/actions';
import { useProject } from '../store/projectStore';
import { toast } from '../store/uiStore';
import { addToFolder } from '../library/folders';

export interface DropTarget { kind: TrackKind; lane: number; time: number; track: TrackKind; trackLane: number; x: number; rowTop: number; rowH: number }
interface DragState {
  asset: Asset | null; x: number; y: number; target: DropTarget | null;
  /** Zeiger über einem eigenen Ordner (Mediathek) */
  folder: { id: string; name: string } | null;
  set(p: Partial<Omit<DragState, 'set'>>): void;
}
export const useDrag = create<DragState>((set) => ({ asset: null, x: 0, y: 0, target: null, folder: null, set: (p) => set(p) }));

/** Ordner-Ziel unter dem Zeiger? (Leiste oben beim Ziehen, siehe DragLayer) */
function folderAt(x: number, y: number) {
  const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest('[data-folder]') as HTMLElement | null;
  return el ? { id: el.dataset.folder!, name: el.dataset.folderName ?? '' } : null;
}
const AUDIO: TrackKind[] = ['voice', 'music', 'sfx'];

/** Auf welche Spur kommt das Medium, wenn es auf Zeile `kind` fällt? */
export function trackForDrop(a: Pick<Asset, 'kind' | 'category' | 'sub'>, kind: TrackKind, lane: number): { track: TrackKind; lane: number } {
  if (a.kind === 'audio') return AUDIO.includes(kind) ? { track: kind, lane } : { track: trackForAsset(a as Asset), lane: 0 };
  if (kind === 'overlay') return { track: 'overlay', lane };
  if (kind === 'video') return { track: 'video', lane: 0 };
  // Bild/Video auf Text-/Effekt-Zeile → als Overlay obenauf; auf Tonspur → Hauptspur
  if (kind === 'text' || kind === 'adjust') return { track: 'overlay', lane: 0 };
  return { track: trackForAsset(a as Asset) === 'overlay' ? 'overlay' : 'video', lane: 0 };
}

/** Ziel unter dem Zeiger: Spur-Zeile der Timeline + Zeit (rastet an Clip-Kanten und Abspielkopf ein) */
export function dropTargetAt(x: number, y: number, a: Asset): DropTarget | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const row = el?.closest('[data-row]') as HTMLElement | null;
  const tl = document.querySelector('[data-testid=timeline]') as HTMLElement | null;
  if (!row || !tl || !tl.contains(row)) return null;
  const [kind, laneS] = row.dataset.row!.split(':') as [TrackKind, string];
  const lane = +laneS || 0;
  const r = tl.getBoundingClientRect();
  const zoom = +(tl.dataset.zoom || 60);
  const pad = tl.clientWidth / 2;
  let time = Math.max(0, (x - r.left + tl.scrollLeft - pad) / zoom);
  // Einrasten: Clip-Kanten dieser Zeile, Abspielkopf, 0 (innerhalb ~12 px)
  const d = useProject.getState().project?.data;
  const snapPts = [0, useProject.getState().time];
  for (const c of d?.clips ?? []) snapPts.push(c.start, c.start + c.duration);
  let best = 12 / zoom;
  for (const p of snapPts) if (Math.abs(p - time) < best) { best = Math.abs(p - time); time = p; }
  const { track, lane: trackLane } = trackForDrop(a, kind, lane);
  const rr = row.getBoundingClientRect();
  return { kind, lane, time: Math.round(time * 100) / 100, track, trackLane, x: r.left + pad + time * zoom - tl.scrollLeft, rowTop: rr.top, rowH: rr.height };
}

/** Ablegen: Clip an der Stelle einfügen */
export function dropAsset(a: Asset, t: DropTarget) {
  if (!useProject.getState().project) { toast('Öffne zuerst ein Projekt', 'error'); return; }
  addAsset(a, { track: t.track, at: t.time, lane: t.trackLane });
  toast('Eingefügt', 'ok');
}

/**
 * Zeiger-Handler für eine Medien-Kachel: Maus/Pencil ziehen sofort (ab 6 px), Finger nach kurzem Halten (300 ms).
 * Liefert true zurück, wenn ein Ziehen stattfand (dann kein „Antippen“ auslösen).
 */
export function startMediaDrag(e: React.PointerEvent, a: Asset): () => boolean {
  const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
  const touch = e.pointerType === 'touch';
  const target = e.currentTarget as HTMLElement;
  let dragging = false, dragged = false, cancelled = false, inTl = false;
  let hold = 0;
  const stopScroll = (ev: TouchEvent) => { if (dragging) ev.preventDefault(); };
  const begin = (x: number, y: number) => {
    if (dragging || cancelled) return;
    dragging = dragged = true;
    try { target.setPointerCapture(id); } catch { /* egal */ }
    document.body.classList.add('dragging-media');
    useDrag.getState().set({ asset: a, x, y, target: dropTargetAt(x, y, a), folder: folderAt(x, y) });
    navigator.vibrate?.(10);
  };
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    const dist = Math.hypot(ev.clientX - x0, ev.clientY - y0);
    if (!dragging) {
      if (touch) { if (dist > 10) { cancelled = true; cleanup(); } return; } // Finger bewegt sich vorher → Liste scrollt
      if (dist > 6) begin(ev.clientX, ev.clientY); else return;
    }
    const folder = folderAt(ev.clientX, ev.clientY);
    useDrag.getState().set({ x: ev.clientX, y: ev.clientY, folder, target: folder ? null : dropTargetAt(ev.clientX, ev.clientY, a) });
    // Erst automatisch scrollen, wenn der Zeiger einmal richtig in der Timeline war –
    // sonst scrollt sie schon beim Losziehen aus dem Medien-Fenster (das unten über der Timeline liegt)
    if (!inTl) inTl = insideTimeline(ev.clientX, ev.clientY);
    if (inTl) autoScroll(ev.clientX, ev.clientY);
  };
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    const f = dragging ? folderAt(ev.clientX, ev.clientY) : null;
    const t = dragging && !f ? dropTargetAt(ev.clientX, ev.clientY, a) : null;
    cleanup();
    if (f) addToFolder(a.id, f.id).then((ok) => { if (!ok) toast(`Liegt schon in „${f.name}“`); });
    else if (t) dropAsset(a, t);
  };
  const cleanup = () => {
    clearTimeout(hold);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    window.removeEventListener('touchmove', stopScroll);
    if (dragging) { document.body.classList.remove('dragging-media'); useDrag.getState().set({ asset: null, target: null, folder: null }); }
    dragging = false;
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('touchmove', stopScroll, { passive: false });
  if (touch) hold = window.setTimeout(() => begin(x0, y0), 300);
  return () => dragged;
}

function insideTimeline(x: number, y: number) {
  const tl = document.querySelector('[data-testid=timeline]') as HTMLElement | null;
  if (!tl) return false;
  const r = tl.getBoundingClientRect();
  return x > r.left + 40 && x < r.right - 40 && y > r.top + 30 && y < r.bottom - 30;
}

/** Timeline am Rand automatisch weiterscrollen */
function autoScroll(x: number, y: number) {
  const tl = document.querySelector('[data-testid=timeline]') as HTMLElement | null;
  if (!tl) return;
  const r = tl.getBoundingClientRect();
  const inY = y > r.top - 20 && y < r.bottom + 20, inX = x > r.left - 20 && x < r.right + 20;
  if (inY && x < r.left + 40 && x > r.left - 20) tl.scrollLeft -= 12;
  else if (inY && x > r.right - 40 && x < r.right + 20) tl.scrollLeft += 12;
  // Spuren außerhalb des sichtbaren Bereichs: oben/unten am Rand weiterscrollen
  if (inX && y < r.top + 24 && y > r.top - 20) tl.scrollTop -= 10;
  else if (inX && y > r.bottom - 24 && y < r.bottom + 20) tl.scrollTop += 10;
}
