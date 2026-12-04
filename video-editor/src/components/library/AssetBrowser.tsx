// Virtualisierte Mediathek-Liste: Suche über IndexedDB-Index, Zeilen werden nur für den sichtbaren Bereich geladen
import { memo, useEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { db } from '../../db/db';
import { useLive } from '../../hooks/useLive';
import { useFileUrl } from '../../hooks/useFileUrl';
import type { Asset, AssetCategory } from '../../types';
import { MUSIC_MOODS, SFX_TYPES, VIDEO_SUBS, IMAGE_SUBS } from '../../types';
import { addAsset } from '../../store/actions';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { ensurePeaks } from '../../library/peaksQueue';
import { importFiles } from '../../library/importer';
import { searchKeys, type AssetQuery } from '../../library/search';
import { togglePreview, stopPreview, usePreviewId } from '../../library/audition';
import { fmtTime } from '../format';
import { assetActions } from './assetActions';
import { startMediaDrag } from '../../ui/dragMedia';
import { FolderBar, FolderView } from './Folders';
import { useItemSheet, useSelection } from './selection';
import { SelectionBar, SortSelect } from './ManageTools';
import type { AssetSort } from '../../library/search';

const SORT_KEY = 'seacut.lib.sort';
const loadSort = (): AssetSort => { try { return (localStorage.getItem(SORT_KEY) as AssetSort) || 'name'; } catch { return 'name'; } };

function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

/** Zeilen für die gegebenen Schlüssel (reaktiv, z. B. Favoriten) */
function useRows(keys: string[]): Map<string, Asset> {
  const joined = keys.join('|');
  const rows = useLive(() => db.assets.bulkGet(keys), [joined], [] as (Asset | undefined)[]);
  const m = new Map<string, Asset>();
  rows.forEach((r) => r && m.set(r.id, r));
  return m;
}

export default function AssetBrowser({ category, onManage }: { category: AssetCategory; onManage: () => void }) {
  const [text, setText] = useState('');
  const [sub, setSub] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [folder, setFolder] = useState<string | null>(null);
  const [bpm, setBpm] = useState<[number, number] | null>(null);
  const [sort, setSortState] = useState<AssetSort>(loadSort);
  const setSort = (v: AssetSort) => { setSortState(v); try { localStorage.setItem(SORT_KEY, v); } catch { /* privat */ } };
  const selOn = useSelection((s) => s.on);
  useEffect(() => () => useSelection.getState().setOn(false), [category]);
  const q: AssetQuery = { category, sub, text: useDebounced(text, 150), favOnly, bpmMin: bpm?.[0], bpmMax: bpm?.[1], sort };
  const t0 = useRef(performance.now());
  const [ms, setMs] = useState(0);
  const keys = useLive(async () => { t0.current = performance.now(); const k = await searchKeys(q); setMs(performance.now() - t0.current); return k; },
    [category, sub, q.text, favOnly, bpm?.[0], bpm?.[1], sort], null as string[] | null);
  const total = useLive(() => db.assets.where('category').equals(category).count(), [category], 0);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);
  const subs: readonly string[] | null = category === 'music' ? [...MUSIC_MOODS, 'eigene'] : category === 'sfx' ? [...SFX_TYPES, 'eigene'] : category === 'video' ? VIDEO_SUBS : category === 'image' ? IMAGE_SUBS : null;
  const isAudio = category === 'music' || category === 'sfx' || category === 'voice';

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-2 flex flex-col gap-2 shrink-0">
        <div className="flex gap-2">
          <input type="search" className="field !py-2.5" placeholder="Suche nach Name, Tag, Stimmung …" value={text} onChange={(e) => setText(e.target.value)} data-testid="lib-search" />
          <button className={favOnly ? 'opt-on' : 'opt'} onClick={() => setFavOnly(!favOnly)} aria-label="Nur Favoriten">★</button>
        </div>
        <FolderBar value={folder} onChange={setFolder} />
        {!folder && (subs || category === 'music') && (
          <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
            {subs && <button className={!sub ? 'opt-on' : 'opt'} onClick={() => setSub(null)}>Alle</button>}
            {subs?.map((s) => <button key={s} className={sub === s ? 'opt-on' : 'opt'} onClick={() => setSub(sub === s ? null : s)} data-testid={`sub-${s}`}>{s}</button>)}
            {category === 'music' && ([[60, 90, 'langsam'], [90, 120, 'mittel'], [120, 200, 'schnell']] as const).map(([a, b, l]) => (
              <button key={l} className={bpm?.[0] === a ? 'opt-on' : 'opt'} onClick={() => setBpm(bpm?.[0] === a ? null : [a, b])}>{l} {a}–{b}</button>
            ))}
          </div>
        )}
        <div className="flex justify-between items-center gap-1.5 text-[11px] text-slate-500 min-h-[32px] min-w-0">
          <SortSelect value={sort} onChange={setSort} />
          <button className={`${selOn ? 'opt-on' : 'opt'} !min-h-[32px] !text-xs`} onClick={() => useSelection.getState().setOn(!selOn)} data-testid="lib-select">{selOn ? 'Auswählen ✓' : 'Auswählen'}</button>
          <span className="flex-1 truncate" data-testid="lib-count">{keys ? `${keys.length.toLocaleString('de-DE')} von ${total.toLocaleString('de-DE')}` : '…'}{keys && ms > 0 ? ` · ${Math.round(ms)} ms` : ''}</span>
          {category !== 'user' && <button className="opt !min-h-[36px] shrink-0" onClick={onManage}>📦 Verwalten</button>}
        </div>
          {category === 'user' && (
            <div className="flex gap-1.5 min-w-0">
              <button className="opt !min-h-[36px] flex-1 min-w-0 truncate !bg-accent !text-ink-950" onClick={() => fileRef.current?.click()}>＋ Aus Fotos/Dateien</button>
              <button className="opt !min-h-[36px] !text-xs shrink-0" onClick={() => dirRef.current?.click()} title="Ganzen Ordner importieren">📁 Ordner</button>
              <input ref={dirRef} type="file" multiple hidden {...{ webkitdirectory: '', directory: '' } as any} data-testid="user-dir-input" onChange={async (e) => {
                const files = Array.from(e.target.files || []); e.target.value = '';
                if (!files.length) return;
                toast(`Importiere ${files.length} Dateien …`);
                try { const r = await importFiles(files, 'auto'); toast(`${r.length} Medien aus dem Ordner importiert`, 'ok'); } catch (err: any) { toast(err.message, 'error'); }
              }} />
              <input ref={fileRef} type="file" accept="image/*,video/*,audio/*" multiple hidden data-testid="user-file-input" onChange={async (e) => {
                const files = Array.from(e.target.files || []); e.target.value = '';
                if (!files.length) return;
                toast('Importiere …');
                try { const r = await importFiles(files, 'auto'); toast(`${r.length} Dateien importiert`, 'ok'); } catch (err: any) { toast(err.message, 'error'); }
              }} />
            </div>
          )}
      </div>
      {folder ? <FolderView folderId={folder} text={text} onClose={() => setFolder(null)} /> : total === 0 ? (
        <div className="p-4 text-sm text-slate-500 text-center">
          Noch nichts hier. {category === 'user' ? 'Füge Fotos/Videos aus deiner Mediathek hinzu.' : category === 'voice' ? 'Nimm ein Voiceover auf.' : <>Lade Pakete im <button className="underline text-accent" onClick={onManage}>Download-Center</button> oder importiere ein ZIP.</>}
        </div>
      ) : isAudio ? <AudioList keys={keys ?? []} /> : <ThumbGrid keys={keys ?? []} />}
      {selOn && !folder && <SelectionBar keys={keys ?? []} />}
    </div>
  );
}

function AudioList({ keys }: { keys: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({ count: keys.length, getScrollElement: () => ref.current, estimateSize: () => 64, overscan: 6 });
  const items = v.getVirtualItems();
  const rows = useRows(items.map((i) => keys[i.index]));
  return (
    <div ref={ref} className="flex-1 h-full overflow-y-auto scroll-thin px-2 pb-2" data-testid="lib-list">
      <div style={{ height: v.getTotalSize(), position: 'relative' }}>
        {items.map((vi) => {
          const a = rows.get(keys[vi.index]);
          return (
            <div key={keys[vi.index]} style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${vi.start}px)`, height: vi.size }} className="py-0.5">
              {a ? <AudioRow a={a} /> : <div className="h-full rounded-xl bg-ink-700/40" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const AudioRow = memo(function AudioRow({ a }: { a: Asset }) {
  const pid = usePreviewId();
  const peaks = useLive(() => db.peaks.get(a.id).then((r) => r?.peaks), [a.id], undefined as number[] | undefined);
  useEffect(() => { if (!a.duration || (a.category === 'music' && !a.bpm)) ensurePeaks(a.id); }, [a.id, a.duration, a.bpm, a.category]);
  useEffect(() => { const t = setTimeout(() => { if (!peaks) ensurePeaks(a.id); }, 400); return () => clearTimeout(t); }, [peaks, a.id]);
  const playing = pid === a.id;
  const selOn = useSelection((s) => s.on);
  const picked = useSelection((s) => s.ids.has(a.id));
  return (
    <div className={`h-full flex items-center gap-1.5 rounded-xl pl-1.5 ${picked ? 'bg-white/15 ring-1 ring-white' : 'bg-ink-700/60'}`} data-testid="audio-row" data-picked={picked ? '1' : undefined}
      onClick={(e) => { if (selOn && !(e.target as HTMLElement).closest('button')) useSelection.getState().toggle(a.id); }}
      onPointerDown={(e) => { if (!selOn && !(e.target as HTMLElement).closest('button')) startMediaDrag(e, a); }}>
      <button className={`w-11 h-11 shrink-0 rounded-full grid place-items-center ${playing ? 'bg-accent text-ink-950' : 'bg-ink-600'}`} onClick={() => togglePreview(a)} aria-label="Vorhören">{playing ? '■' : '▶'}</button>
      <div className="flex-1 min-w-0" onContextMenu={(e) => { e.preventDefault(); useItemSheet.getState().open(a.id); }}>
        <div className="text-sm truncate font-medium" title={a.title}>{a.title}</div>
        <div className="flex items-center gap-2">
          <MiniWave peaks={peaks} />
          <span className="text-[10px] text-slate-400 shrink-0">{a.sub ? a.sub + ' · ' : ''}{a.bpm ? a.bpm + ' BPM · ' : ''}{a.duration ? fmtTime(a.duration) : '…'}</span>
        </div>
      </div>
      <button className="w-9 h-11 shrink-0 text-slate-400" onClick={() => assetActions(a)} aria-label="Ausschnitt speichern" data-testid="trim-asset">✂︎</button>
      <button className={`w-11 h-11 text-xl shrink-0 ${a.favorite ? 'text-warn' : 'text-slate-600'}`} onClick={() => db.assets.update(a.id, { favorite: a.favorite ? 0 : 1 })} aria-label="Favorit">★</button>
      <button className="w-8 h-11 shrink-0 text-slate-400" onClick={() => useItemSheet.getState().open(a.id)} aria-label="Bearbeiten" data-testid="asset-more">⋯</button>
      {selOn ? (
        <button className={`w-11 h-11 shrink-0 rounded-xl mr-1 grid place-items-center text-lg ${picked ? 'bg-white text-black' : 'bg-ink-600'}`} onClick={() => useSelection.getState().toggle(a.id)} aria-label="Auswählen" data-testid="pick-asset">{picked ? '✓' : ''}</button>
      ) : <button className="w-11 h-11 shrink-0 rounded-xl bg-accent text-ink-950 font-bold text-xl mr-1" onClick={() => { stopPreview(); addAsset(a); toast(useProject.getState().project ? 'Hinzugefügt' : 'Öffne zuerst ein Projekt, dann kannst du es einfügen', useProject.getState().project ? 'ok' : 'info'); }} aria-label="Hinzufügen" data-testid="add-asset">＋</button>}
    </div>
  );
});

function MiniWave({ peaks }: { peaks?: number[] }) {
  if (!peaks?.length) return <div className="h-4 flex-1 bg-ink-600/40 rounded" />;
  const n = 60, step = peaks.length / n;
  return (
    <svg viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" className="h-4 flex-1 text-accent/70">
      {Array.from({ length: n }, (_, i) => peaks[Math.floor(i * step)] ?? 0).map((p, i) => <rect key={i} x={i + 0.15} width={0.7} y={5 - p * 5} height={Math.max(0.3, p * 10)} fill="currentColor" />)}
    </svg>
  );
}

function ThumbGrid({ keys }: { keys: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cols = Math.max(3, Math.floor(w / 110));
  const rowH = ((w - 16) / cols) * 1.33 + 6;
  const rowsCount = Math.ceil(keys.length / cols);
  const v = useVirtualizer({ count: rowsCount, getScrollElement: () => ref.current, estimateSize: () => rowH, overscan: 3 });
  useEffect(() => { v.measure(); }, [cols, rowH]); // eslint-disable-line
  const items = v.getVirtualItems();
  const visibleKeys = items.flatMap((vi) => keys.slice(vi.index * cols, vi.index * cols + cols));
  const rows = useRows(visibleKeys);
  return (
    <div ref={ref} className="flex-1 h-full overflow-y-auto scroll-thin px-2 pb-2" data-testid="lib-list">
      <div style={{ height: v.getTotalSize(), position: 'relative' }}>
        {items.map((vi) => (
          <div key={vi.index} style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${vi.start}px)`, height: vi.size, display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 6, paddingBottom: 6 }}>
            {keys.slice(vi.index * cols, vi.index * cols + cols).map((k) => {
              const a = rows.get(k);
              return a ? <Thumb key={k} a={a} /> : <div key={k} className="rounded-lg bg-ink-700/40" />;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const Thumb = memo(function Thumb({ a }: { a: Asset }) {
  const dragged = useRef<() => boolean>(() => false);
  // Vorschaubild lazy: nur sichtbare Kacheln laden ihr Thumbnail (nie das Original-Video)
  const url = useFileUrl(a.thumbPath ?? (a.kind === 'image' ? a.path : undefined));
  const pid = usePreviewId();
  const selOn = useSelection((s) => s.on);
  const picked = useSelection((s) => s.ids.has(a.id));
  return (
    <div className={`relative rounded-lg overflow-hidden bg-ink-950 ${picked ? 'ring-2 ring-white' : ''}`} data-testid="thumb" data-kind={a.kind} data-picked={picked ? '1' : undefined}>
      <button className="absolute inset-0" onPointerDown={(e) => { if (a.kind !== 'audio' && !selOn) dragged.current = startMediaDrag(e, a); }} onClick={() => { if (selOn) { useSelection.getState().toggle(a.id); return; } if (dragged.current()) return; if (a.kind === 'audio') togglePreview(a); else { addAsset(a); toast(useProject.getState().project ? 'Hinzugefügt' : 'Öffne zuerst ein Projekt, dann kannst du es einfügen', useProject.getState().project ? 'ok' : 'info'); } }}
        onContextMenu={(e) => { e.preventDefault(); useItemSheet.getState().open(a.id); }} title={a.title} data-testid="add-asset">
        {url ? <img src={url} loading="lazy" decoding="async" className="w-full h-full object-cover" draggable={false} /> :
          <div className="w-full h-full grid place-items-center text-2xl text-ink-500">{a.kind === 'audio' ? (pid === a.id ? '■' : '🎙️') : a.kind === 'video' ? '🎞️' : '🖼️'}</div>}
      </button>
      {selOn && <span className={`absolute top-1 left-1 w-6 h-6 rounded-full grid place-items-center text-xs pointer-events-none ${picked ? 'bg-white text-black' : 'bg-black/60 border border-white/70'}`}>{picked ? '✓' : ''}</span>}
      {!selOn && <button className="absolute top-0 left-0 w-9 h-9 grid place-items-start justify-items-start p-1 text-white/80 drop-shadow text-sm" onClick={() => useItemSheet.getState().open(a.id)} aria-label="Bearbeiten" data-testid="asset-more">⋯</button>}
      {a.kind === 'video' && a.duration && <span className="absolute bottom-1 left-1 text-[10px] bg-black/70 px-1 rounded pointer-events-none">{fmtTime(a.duration)}</span>}
      {a.kind === 'video' && <button className="absolute bottom-0 right-0 w-11 h-11 grid place-items-end justify-items-end p-1 text-sm drop-shadow" onClick={() => assetActions(a)} aria-label="Ton aus Video extrahieren" data-testid="extract-audio">🔊</button>}
      <button className={`absolute top-0 right-0 w-11 h-11 grid place-items-start justify-items-end p-1 text-base drop-shadow ${a.favorite ? 'text-warn' : 'text-white/50'}`} onClick={() => db.assets.update(a.id, { favorite: a.favorite ? 0 : 1 })} aria-label="Favorit">★</button>
    </div>
  );
});
