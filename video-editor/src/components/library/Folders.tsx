// Eigene Ordner in der Mediathek: Leiste (Ziel zum Hineinziehen) + Ansicht eines Ordners
import { useRef } from 'react';
import { db } from '../../db/db';
import { useLive } from '../../hooks/useLive';
import { useFileUrl } from '../../hooks/useFileUrl';
import type { Asset } from '../../types';
import { addAsset } from '../../store/actions';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { togglePreview, usePreviewId } from '../../library/audition';
import { loadFolders, createFolder, renameFolder, deleteFolder, removeFromFolder, folderKeys, type Folder } from '../../library/folders';
import { startMediaDrag } from '../../ui/dragMedia';
import { fmtTime } from '../format';

export const useFolders = () => useLive(() => loadFolders(), [], [] as Folder[]);

/** Ordner-Leiste: „Alle“ + Ordner (Ziel für Drag & Drop) + „＋ Ordner“ */
export function FolderBar({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const folders = useFolders();
  return (
    <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1" data-testid="folder-bar">
      <button className={!value ? 'opt-on !min-h-[36px] !text-xs' : 'opt !min-h-[36px] !text-xs'} onClick={() => onChange(null)} data-testid="folder-all">Alle</button>
      {folders.map((f) => (
        <button key={f.id} data-folder={f.id} data-folder-name={f.name} className={value === f.id ? 'opt-on !min-h-[36px] !text-xs' : 'opt !min-h-[36px] !text-xs'}
          onClick={() => onChange(value === f.id ? null : f.id)} data-testid="folder-chip"
          onContextMenu={(e) => { e.preventDefault(); const n = prompt('Ordner umbenennen', f.name); if (n) renameFolder(f.id, n); }}>
          📁 {f.name}
        </button>
      ))}
      <button className="opt !min-h-[36px] !text-xs" data-testid="folder-new"
        onClick={async () => { const n = prompt('Name des neuen Ordners', 'Kreuzfahrt Tag 1'); if (n) { const f = await createFolder(n); if (f) { onChange(f.id); toast('Ordner angelegt – zieh Medien auf den Ordner-Knopf, um sie hineinzulegen', 'ok'); } } }}>＋ Ordner</button>
    </div>
  );
}

/** Inhalt eines Ordners: alle Arten gemischt; antippen = einfügen, ✕ = aus dem Ordner nehmen */
export function FolderView({ folderId, text, onClose }: { folderId: string; text: string; onClose: () => void }) {
  const folders = useFolders();
  const f = folders.find((x) => x.id === folderId);
  const keys = useLive(() => folderKeys(folderId, text), [folderId, text], [] as string[]);
  const rows = useLive(() => db.assets.bulkGet(keys), [keys.join('|')], [] as (Asset | undefined)[]);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto scroll-thin px-2 pb-2 flex flex-col gap-2" data-testid="folder-view">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span className="flex-1">{keys.length} Medien in „{f?.name}“ · Medien hierher ziehen: auf den Ordner-Knopf oben</span>
        <button className="opt !min-h-[32px] !text-xs" onClick={() => { const n = prompt('Ordner umbenennen', f?.name); if (n && f) renameFolder(f.id, n); }}>Umbenennen</button>
        <button className="opt !min-h-[32px] !text-xs !text-hot" data-testid="folder-delete" onClick={async () => { if (f && confirm(`Ordner „${f.name}“ löschen? Die Medien bleiben erhalten.`)) { await deleteFolder(f.id); onClose(); } }}>Löschen</button>
      </div>
      {keys.length === 0 && <p className="text-sm text-slate-500 p-4 text-center">Noch leer. Halte ein Bild, Video oder einen Sound in einer anderen Ansicht kurz gedrückt und zieh es auf „📁 {f?.name}“.</p>}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
        {rows.map((a) => a && <FolderItem key={a.id} a={a} folderId={folderId} />)}
      </div>
    </div>
  );
}

function FolderItem({ a, folderId }: { a: Asset; folderId: string }) {
  const url = useFileUrl(a.thumbPath ?? (a.kind === 'image' ? a.path : undefined));
  const pid = usePreviewId();
  const dragged = useRef<() => boolean>(() => false);
  const add = () => { addAsset(a); toast(useProject.getState().project ? 'Hinzugefügt' : 'Öffne zuerst ein Projekt', useProject.getState().project ? 'ok' : 'info'); };
  return (
    <div className="relative rounded-lg overflow-hidden bg-ink-900 aspect-[3/4]" data-testid="folder-item">
      <button className="absolute inset-0" onPointerDown={(e) => { dragged.current = startMediaDrag(e, a); }} onClick={() => { if (dragged.current()) return; a.kind === 'audio' ? togglePreview(a) : add(); }} title={a.title}>
        {url ? <img src={url} className="w-full h-full object-cover" draggable={false} /> :
          <div className="w-full h-full grid place-items-center text-2xl text-slate-500">{a.kind === 'audio' ? (pid === a.id ? '■' : '♪') : '🎞'}</div>}
      </button>
      <span className="absolute bottom-0 inset-x-0 text-[10px] px-1 py-0.5 bg-black/70 truncate pointer-events-none">{a.title}{a.duration ? ` · ${fmtTime(a.duration)}` : ''}</span>
      {a.kind === 'audio' && <button className="absolute top-0 left-0 w-9 h-9 grid place-items-center text-sm bg-black/50 rounded-br-lg" onClick={add} aria-label="Einfügen">＋</button>}
      <button className="absolute top-0 right-0 w-9 h-9 grid place-items-center text-xs bg-black/50 rounded-bl-lg" onClick={() => removeFromFolder(a.id, folderId)} aria-label="Aus Ordner nehmen" data-testid="folder-remove">✕</button>
    </div>
  );
}
