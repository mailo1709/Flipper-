import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { db } from '../db/db';
import { useLive } from '../hooks/useLive';
import { useFileUrl } from '../hooks/useFileUrl';
import type { Asset, AssetCategory } from '../types';
import { MUSIC_MOODS, SFX_TYPES } from '../types';
import { addAsset, addText, setTransition } from '../store/actions';
import { useUI, toast } from '../store/uiStore';
import { useProject } from '../store/projectStore';
import { fileUrl } from '../storage/files';
import { ensurePeaks } from '../library/peaksQueue';
import { importFiles } from '../library/importer';
import { TRANSITIONS } from '../engine/effects';
import { TEXT_PRESETS } from '../engine/text';
import { fmtTime } from './format';
import LibraryManager from './LibraryManager';

const TABS: { id: string; label: string; icon: string }[] = [
  { id: 'user', label: 'Meine', icon: '📱' },
  { id: 'music', label: 'Musik', icon: '🎵' },
  { id: 'sfx', label: 'Sounds', icon: '💥' },
  { id: 'image', label: 'Bilder', icon: '🖼️' },
  { id: 'overlay', label: 'Overlays', icon: '✨' },
  { id: 'text', label: 'Text', icon: 'T' },
  { id: 'transitions', label: 'Übergänge', icon: '⧉' },
  { id: 'voice', label: 'Aufnahmen', icon: '🎙️' },
];

// ── Vorhören ──
let previewEl: HTMLAudioElement | null = null;
let previewId: string | null = null;
const previewListeners = new Set<(id: string | null) => void>();
async function togglePreview(a: Asset) {
  if (!previewEl) { previewEl = new Audio(); previewEl.onended = () => setPreview(null); }
  if (previewId === a.id) { previewEl.pause(); setPreview(null); return; }
  previewEl.src = await fileUrl(a.path);
  previewEl.currentTime = 0;
  previewEl.play().catch(() => {});
  setPreview(a.id);
}
function setPreview(id: string | null) { previewId = id; previewListeners.forEach((f) => f(id)); }
export function stopPreview() { previewEl?.pause(); setPreview(null); }
function usePreviewId() {
  const [id, setId] = useState<string | null>(previewId);
  useEffect(() => { previewListeners.add(setId); return () => { previewListeners.delete(setId); }; }, []);
  return id;
}

/** Mediathek-Browser mit Kategorie-Reitern (z. B. ['user','image','overlay'] oder ['music','sfx']) */
export default function LibraryPanel({ tabs = TABS.map((t) => t.id) }: { tabs?: string[] }) {
  const stored = useUI((s) => s.libraryTab);
  const setTab = useUI((s) => s.setLibraryTab);
  const tab = tabs.includes(stored) ? stored : tabs[0];
  const [manage, setManage] = useState(false);
  const shown = TABS.filter((t) => tabs.includes(t.id));
  return (
    <div className="flex flex-col h-full min-h-0">
      {shown.length > 1 && (
        <div className="flex gap-1.5 px-2 pb-2 shrink-0 overflow-x-auto scroll-thin">
          {shown.map((t) => (
            <button key={t.id} className={tab === t.id ? 'opt-on' : 'opt'} onClick={() => setTab(t.id)} data-testid={`tab-${t.id}`}>
              <span>{t.icon}</span>{t.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex-1 min-h-0">
        {tab === 'text' ? <TextTab /> : tab === 'transitions' ? <TransitionsTab /> : <AssetBrowser key={tab} category={tab as AssetCategory} onManage={() => setManage(true)} />}
      </div>
      {manage && <LibraryManager onClose={() => setManage(false)} />}
    </div>
  );
}

function AssetBrowser({ category, onManage }: { category: AssetCategory; onManage: () => void }) {
  const [q, setQ] = useState('');
  const [sub, setSub] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const items = useLive(
    () => db.assets.where('category').equals(category).toArray(),
    [category],
    [] as Asset[],
  );
  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = items.filter((a) => (!sub || a.sub === sub) && (!favOnly || a.favorite) && words.every((w) => a.search.includes(w)));
    out.sort((a, b) => b.favorite - a.favorite || (category === 'user' ? b.createdAt - a.createdAt : a.title.localeCompare(b.title)));
    return out;
  }, [items, q, sub, favOnly, category]);

  const subs = category === 'music' ? MUSIC_MOODS : category === 'sfx' ? SFX_TYPES : null;
  const isAudio = category === 'music' || category === 'sfx';

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-2 flex flex-col gap-2 shrink-0">
        <div className="flex gap-2">
          <input type="search" className="field !py-1.5" placeholder="Suche nach Name oder Tag …" value={q} onChange={(e) => setQ(e.target.value)} data-testid="lib-search" />
          <button className={favOnly ? 'opt-on' : 'opt'} onClick={() => setFavOnly(!favOnly)} title="Nur Favoriten">★</button>
        </div>
        {subs && (
          <div className="flex gap-1 overflow-x-auto scroll-thin pb-1">
            <button className={!sub ? 'opt-on' : 'opt'} onClick={() => setSub(null)}>Alle</button>
            {subs.map((s) => <button key={s} className={sub === s ? 'opt-on' : 'opt'} onClick={() => setSub(s)}>{s}</button>)}
          </div>
        )}
        <div className="flex justify-between items-center text-[11px] text-slate-500">
          <span>{filtered.length} von {items.length}</span>
          {category === 'user' ? (
            <>
              <button className="chip !bg-accent !text-ink-950" onClick={() => fileRef.current?.click()}>＋ Aus Fotos/Dateien</button>
              <input ref={fileRef} type="file" accept="image/*,video/*,audio/*" multiple hidden data-testid="user-file-input" onChange={async (e) => {
                const files = Array.from(e.target.files || []); e.target.value = '';
                if (!files.length) return;
                toast('Importiere …');
                try { const r = await importFiles(files, 'auto'); toast(`${r.length} Dateien importiert`, 'ok'); } catch (err: any) { toast(err.message, 'error'); }
              }} />
            </>
          ) : <button className="chip" onClick={onManage}>📦 Importieren</button>}
        </div>
      </div>
      {items.length === 0 ? (
        <div className="p-4 text-sm text-slate-500 text-center">
          Noch nichts hier. {category === 'user' ? 'Füge Fotos/Videos aus deiner Mediathek hinzu.' : <>Importiere ein ZIP-Paket oder erzeuge das Demo-Paket über <button className="underline text-accent" onClick={onManage}>Mediathek verwalten</button>.</>}
        </div>
      ) : isAudio ? <AudioList items={filtered} /> : <ThumbGrid items={filtered} />}
    </div>
  );
}

function AudioList({ items }: { items: Asset[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({ count: items.length, getScrollElement: () => ref.current, estimateSize: () => 62, overscan: 8 });
  return (
    <div ref={ref} className="flex-1 h-full overflow-y-auto scroll-thin px-2 pb-2">
      <div style={{ height: v.getTotalSize(), position: 'relative' }}>
        {v.getVirtualItems().map((vi) => (
          <div key={items[vi.index].id} style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${vi.start}px)`, height: vi.size }} className="py-0.5">
            <AudioRow a={items[vi.index]} />
          </div>
        ))}
      </div>
    </div>
  );
}

const AudioRow = memo(function AudioRow({ a }: { a: Asset }) {
  const pid = usePreviewId();
  useEffect(() => { if (!a.peaks || !a.duration) ensurePeaks(a.id); }, [a.id, a.peaks, a.duration]);
  const playing = pid === a.id;
  return (
    <div className="h-full flex items-center gap-2 rounded-lg bg-ink-700/60 px-2" data-testid="audio-row">
      <button className={`w-11 h-11 shrink-0 rounded-full grid place-items-center ${playing ? 'bg-accent text-ink-950' : 'bg-ink-600'}`} onClick={() => togglePreview(a)} aria-label="Vorhören">{playing ? '■' : '▶'}</button>
      <div className="flex-1 min-w-0">
        <div className="text-sm truncate font-medium" title={a.title}>{a.title}</div>
        <div className="flex items-center gap-2">
          <MiniWave peaks={a.peaks} />
          <span className="text-[10px] text-slate-400 shrink-0">{a.sub ? a.sub + ' · ' : ''}{a.duration ? fmtTime(a.duration) : '…'}</span>
        </div>
      </div>
      <button className={`w-11 h-11 text-xl ${a.favorite ? 'text-amber-400' : 'text-slate-600'}`} onClick={() => db.assets.update(a.id, { favorite: a.favorite ? 0 : 1 })} aria-label="Favorit">★</button>
      <button className="w-11 h-11 shrink-0 rounded-xl bg-accent text-ink-950 font-bold text-xl" onClick={() => { stopPreview(); addAsset(a); toast('Hinzugefügt', 'ok'); }} aria-label="Hinzufügen" data-testid="add-asset">＋</button>
    </div>
  );
});

function MiniWave({ peaks }: { peaks?: number[] }) {
  if (!peaks?.length) return <div className="h-4 flex-1 bg-ink-600/40 rounded" />;
  const n = 60;
  const step = peaks.length / n;
  const pts = Array.from({ length: n }, (_, i) => peaks[Math.floor(i * step)] ?? 0);
  return (
    <svg viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" className="h-4 flex-1 text-accent/70">
      {pts.map((p, i) => <rect key={i} x={i + 0.15} width={0.7} y={5 - p * 5} height={Math.max(0.3, p * 10)} fill="currentColor" />)}
    </svg>
  );
}

function ThumbGrid({ items }: { items: Asset[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(3);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCols(Math.max(2, Math.floor(el.clientWidth / 110))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const rows = Math.ceil(items.length / cols);
  const rowH = ref.current ? (ref.current.clientWidth - 16) / cols * (16 / 9) * 0.75 + 6 : 140;
  const v = useVirtualizer({ count: rows, getScrollElement: () => ref.current, estimateSize: () => rowH, overscan: 3 });
  useEffect(() => { v.measure(); }, [cols, rowH]); // eslint-disable-line
  return (
    <div ref={ref} className="flex-1 h-full overflow-y-auto scroll-thin px-2 pb-2">
      <div style={{ height: v.getTotalSize(), position: 'relative' }}>
        {v.getVirtualItems().map((vi) => (
          <div key={vi.index} style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${vi.start}px)`, height: vi.size, display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 6 }}>
            {items.slice(vi.index * cols, vi.index * cols + cols).map((a) => <Thumb key={a.id} a={a} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

const Thumb = memo(function Thumb({ a }: { a: Asset }) {
  const url = useFileUrl(a.thumbPath ?? (a.kind === 'image' ? a.path : undefined));
  const pid = usePreviewId();
  return (
    <div className="relative rounded-lg overflow-hidden bg-ink-950 group" data-testid="thumb">
      <button className="absolute inset-0" onClick={() => { if (a.kind === 'audio') togglePreview(a); else { addAsset(a); toast('Hinzugefügt', 'ok'); } }} title={a.title} data-testid="add-asset">
        {url ? <img src={url} loading="lazy" decoding="async" className="w-full h-full object-cover" draggable={false} /> :
          <div className="w-full h-full grid place-items-center text-2xl text-ink-500">{a.kind === 'audio' ? (pid === a.id ? '■' : '🎙️') : a.kind === 'video' ? '🎞️' : '🖼️'}</div>}
      </button>
      {a.kind === 'video' && a.duration && <span className="absolute bottom-1 left-1 text-[10px] bg-black/70 px-1 rounded">{fmtTime(a.duration)}</span>}
      {a.kind === 'audio' && <button className="absolute bottom-1 left-1 right-1 text-[10px] bg-accent text-ink-950 rounded font-bold" onClick={() => addAsset(a)}>＋ {a.title.slice(0, 14)}</button>}
      <button className={`absolute top-1 right-1 text-base drop-shadow ${a.favorite ? 'text-amber-400' : 'text-white/50'}`} onClick={() => db.assets.update(a.id, { favorite: a.favorite ? 0 : 1 })}>★</button>
    </div>
  );
});

export function TextTab() {
  return (
    <div className="p-2 grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto h-full content-start">
      {TEXT_PRESETS.map((p) => (
        <button key={p.label} className="panel p-3 text-left hover:border-accent" onClick={() => addText(p.style)} data-testid="add-text">
          <div style={{ fontFamily: `"${p.style.font ?? (p.style.kind === 'title' ? 'Anton' : 'Montserrat')}"`, color: p.style.color ?? '#fff', fontSize: 18, textTransform: (p.style.uppercase ?? p.style.kind === 'title') ? 'uppercase' : 'none' }}>
            {p.label}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{p.style.kind === 'title' ? 'Titel' : 'Untertitel'}</div>
        </button>
      ))}
    </div>
  );
}

export function TransitionsTab() {
  const project = useProject((s) => s.project);
  const selectedId = useProject((s) => s.selectedId);
  const time = useProject((s) => s.time);
  const vids = (project?.data.clips ?? []).filter((c) => c.track === 'video');
  // Ziel: ausgewählter Video-Clip, sonst der Clip unter dem Abspielkopf
  const target = vids.find((c) => c.id === selectedId) ?? vids.find((c) => time >= c.start && time < c.start + c.duration);
  const idx = target ? vids.indexOf(target) : -1;
  const usable = target && idx > 0;
  return (
    <div className="p-2 flex flex-col gap-2 h-full overflow-y-auto">
      <p className="text-xs text-slate-400">
        {usable ? <>Übergang <b>vor</b> Clip {idx + 1} auf der Video-Spur:</> : 'Wähle auf der Video-Spur einen Clip ab dem 2. Clip aus. Der Übergang wird zwischen ihm und dem vorherigen Clip eingefügt.'}
      </p>
      <div className="grid grid-cols-3 gap-2">
        <button className={`panel p-2 text-xs ${usable && !target!.transitionIn ? '!border-accent' : ''}`} disabled={!usable} onClick={() => target && setTransition(target.id, undefined)}>
          <div className="text-xl">✕</div>Keiner
        </button>
        {TRANSITIONS.map((t) => (
          <button key={t.type} disabled={!usable} data-testid={`tr-${t.type}`}
            className={`panel p-2 text-xs disabled:opacity-40 ${target?.transitionIn?.type === t.type ? '!border-accent bg-accent/10' : ''}`}
            onClick={() => target && setTransition(target.id, { type: t.type, duration: target.transitionIn?.duration ?? 0.6 })}>
            <div className="text-xl">{t.icon}</div>{t.label}
          </button>
        ))}
      </div>
      <button className="btn mt-2" disabled={vids.length < 2} onClick={() => {
        const st = useProject.getState();
        st.commit((d) => { d.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start).slice(1).forEach((c, i) => { void i; c.transitionIn = { type: TRANSITIONS[Math.floor(Math.random() * TRANSITIONS.length)].type, duration: 0.6 }; }); });
        toast('Zufällige Übergänge auf alle Schnitte gesetzt', 'ok');
      }}>🎲 Allen Schnitten Übergänge geben</button>
    </div>
  );
}
