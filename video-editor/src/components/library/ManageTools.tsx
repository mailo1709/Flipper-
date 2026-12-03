// Verwalten in der Mediathek: Sortierung, Auswahl-Modus mit Aktionsleiste, Info-Fenster je Medium
import { useRef, useState } from 'react';
import Modal from '../Modal';
import { db } from '../../db/db';
import type { Asset } from '../../types';
import { useLive } from '../../hooks/useLive';
import { useFileUrl } from '../../hooks/useFileUrl';
import { SORTS, type AssetSort } from '../../library/search';
import { deleteAssets, renameAsset, replaceAssetFile, usageOf } from '../../library/manage';
import { fmtBytes } from '../../storage/persist';
import { toast } from '../../store/uiStore';
import { fmtTime } from '../format';
import { assetActions } from './assetActions';
import { useItemSheet, useSelection } from './selection';

/** Fragt nach, zeigt dabei an, welche Projekte die Medien noch benutzen */
export async function confirmDelete(ids: string[]): Promise<boolean> {
  const use = await usageOf(ids);
  const projects = [...new Set([...use.values()].flat())];
  const what = ids.length === 1 ? 'Dieses Medium' : `Diese ${ids.length} Medien`;
  const warn = projects.length ? `\n\nAchtung: Wird noch benutzt in: ${projects.slice(0, 5).join(', ')}${projects.length > 5 ? ' …' : ''}. Dort fehlt es danach.` : '';
  return confirm(`${what} endgültig löschen?${warn}`);
}

export function SortSelect({ value, onChange }: { value: AssetSort; onChange: (s: AssetSort) => void }) {
  return (
    <select className="field !w-auto !py-1.5 !text-xs" value={value} onChange={(e) => onChange(e.target.value as AssetSort)} aria-label="Sortieren" data-testid="lib-sort">
      {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
    </select>
  );
}

/** Leiste unten im Auswahl-Modus */
export function SelectionBar({ keys }: { keys: string[] }) {
  const { ids, setAll, clear, setOn } = useSelection();
  const n = ids.size;
  const replaceRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const one = n === 1 ? [...ids][0] : null;
  return (
    <div className="shrink-0 border-t border-ink-700 bg-ink-900 px-2 py-2 flex flex-wrap items-center gap-1.5" data-testid="selection-bar">
      <span className="text-xs text-slate-300 mr-1" data-testid="sel-count">{busy || `${n} ausgewählt`}</span>
      <button className="opt !min-h-[38px] !text-xs" onClick={() => (n === keys.length ? clear() : setAll(keys))} data-testid="sel-all">{n === keys.length && n ? 'Keine' : `Alle (${keys.length})`}</button>
      <span className="flex-1" />
      <button className="opt !min-h-[38px] !text-xs" disabled={!one} data-testid="sel-rename" onClick={async () => {
        const a = one && (await db.assets.get(one));
        if (!a) return;
        const t = prompt('Neuer Name', a.title);
        if (t && (await renameAsset(a.id, t))) toast('Umbenannt', 'ok');
      }}>Umbenennen</button>
      <button className="opt !min-h-[38px] !text-xs" disabled={!one} onClick={() => replaceRef.current?.click()} data-testid="sel-replace">Ersetzen</button>
      <input ref={replaceRef} type="file" accept="image/*,video/*,audio/*" hidden data-testid="sel-replace-input" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f || !one) return;
        try { await replaceAssetFile(one, f); toast('Datei ersetzt', 'ok'); } catch (err: any) { toast(err.message, 'error'); }
      }} />
      <button className="opt !min-h-[38px] !text-xs !bg-hot/90 !text-white" disabled={!n} data-testid="sel-delete" onClick={async () => {
        const list = [...ids];
        if (!(await confirmDelete(list))) return;
        const k = await deleteAssets(list, (d, t) => setBusy(`Lösche ${d}/${t} …`));
        setBusy('');
        clear();
        toast(`${k} gelöscht`, 'ok');
      }}>Löschen{n ? ` (${n})` : ''}</button>
      <button className="opt !min-h-[38px] !text-xs" onClick={() => setOn(false)} data-testid="sel-done">Fertig</button>
    </div>
  );
}

/** Info + Bearbeiten für ein einzelnes Medium (lange drücken / ⋯) */
export function ItemSheet() {
  const { id, open } = useItemSheet();
  const a = useLive<Asset | undefined>(async () => (id ? await db.assets.get(id) : undefined), [id], undefined);
  const url = useFileUrl(a ? a.thumbPath ?? (a.kind === 'image' ? a.path : undefined) : undefined);
  const [name, setName] = useState('');
  const [lastId, setLastId] = useState<string | null>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  if (!id || !a) return null;
  if (lastId !== a.id) { setLastId(a.id); setName(a.title); }
  const close = () => open(null);
  return (
    <Modal title="Medium bearbeiten" onClose={close}>
      <div className="flex flex-col gap-3" data-testid="item-sheet">
        <div className="flex gap-3">
          <div className="w-24 h-24 rounded-lg bg-black overflow-hidden grid place-items-center shrink-0">
            {url ? <img src={url} className="w-full h-full object-cover" /> : <span className="text-2xl">{a.kind === 'audio' ? '♪' : '🎞'}</span>}
          </div>
          <div className="text-xs text-slate-400 flex flex-col gap-0.5 min-w-0">
            <span>{a.kind === 'audio' ? 'Ton' : a.kind === 'video' ? 'Video' : 'Bild'}{a.sub ? ' · ' + a.sub : ''}</span>
            {a.duration ? <span>Länge {fmtTime(a.duration)}</span> : null}
            {a.width ? <span>{a.width} × {a.height}</span> : null}
            {a.size ? <span>{fmtBytes(a.size)}</span> : null}
            {a.license && <span className="truncate">Lizenz: {a.license}</span>}
            {a.author && <span className="truncate">Von: {a.author}</span>}
            <span>Hinzugefügt {new Date(a.createdAt).toLocaleDateString('de-DE')}</span>
          </div>
        </div>
        <label className="flex flex-col gap-1 text-xs text-slate-400">Name
          <div className="flex gap-1.5">
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} data-testid="item-name" />
            <button className="opt" disabled={!name.trim() || name === a.title} onClick={async () => { if (await renameAsset(a.id, name)) toast('Umbenannt', 'ok'); }} data-testid="item-rename">Speichern</button>
          </div>
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          <button className="opt" onClick={() => replaceRef.current?.click()} data-testid="item-replace">Datei ersetzen</button>
          <button className="opt" onClick={() => db.assets.update(a.id, { favorite: a.favorite ? 0 : 1 })}>{a.favorite ? '★ Favorit entfernen' : '☆ Als Favorit'}</button>
          {(a.kind === 'audio' || a.kind === 'video') && <button className="opt" onClick={() => { close(); assetActions(a); }}>{a.kind === 'video' ? 'Ton herauslösen' : 'Ausschnitt speichern'}</button>}
          <button className="opt !text-hot" data-testid="item-delete" onClick={async () => {
            if (!(await confirmDelete([a.id]))) return;
            await deleteAssets([a.id]); close(); toast('Gelöscht', 'ok');
          }}>Löschen</button>
        </div>
        <input ref={replaceRef} type="file" accept={a.kind === 'audio' ? 'audio/*' : a.kind === 'video' ? 'video/*' : 'image/*'} hidden data-testid="item-replace-input" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (!f) return;
          try { await replaceAssetFile(a.id, f); toast('Datei ersetzt – Projekte nutzen jetzt die neue Datei', 'ok'); } catch (err: any) { toast(err.message, 'error'); }
        }} />
        <p className="text-[11px] text-slate-500">Tipp: Mit „Datei ersetzen“ tauschst du den Inhalt aus. Alle Projekte, die dieses Medium nutzen, zeigen danach automatisch die neue Datei.</p>
      </div>
    </Modal>
  );
}
