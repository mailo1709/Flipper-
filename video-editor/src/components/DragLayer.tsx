// Anzeige beim Ziehen von Medien: Vorschau am Finger + Einfügestelle in der Timeline
import { useEffect, useState } from 'react';
import { useDrag } from '../ui/dragMedia';
import { loadFolders, type Folder } from '../library/folders';
import { useFileUrl } from '../hooks/useFileUrl';
import { fmtTime } from './format';

const TRACK_NAME: Record<string, string> = { video: 'Hauptspur', overlay: 'Overlay', voice: 'Voiceover', music: 'Musik', sfx: 'Sounds', text: 'Text', adjust: 'Effekte' };

export default function DragLayer() {
  const { asset, x, y, target, folder } = useDrag();
  const url = useFileUrl(asset ? asset.thumbPath ?? (asset.kind === 'image' ? asset.path : undefined) : undefined);
  const [folders, setFolders] = useState<Folder[]>([]);
  useEffect(() => { if (asset) loadFolders().then(setFolders).catch(() => setFolders([])); }, [asset]);
  if (!asset) return null;
  return (
    <div className="fixed inset-0 z-[95] pointer-events-none" data-testid="drag-layer">
      {folders.length > 0 && (
        // Eigene Ordner oben über der Vorschau – nie über der Timeline, damit sich die Ziele nicht überdecken
        <div className="absolute left-0 right-0 flex justify-center px-3" style={{ top: 'calc(env(safe-area-inset-top) + 56px)' }} data-testid="drag-folders">
          <div className="flex flex-wrap justify-center gap-1.5 max-w-full p-1.5 rounded-xl bg-black/75 backdrop-blur">
            {folders.map((f) => (
              <div key={f.id} data-folder={f.id} data-folder-name={f.name} data-testid="drag-folder"
                className={`pointer-events-auto px-3 h-9 grid place-items-center rounded-lg text-xs font-medium border ${folder?.id === f.id ? 'bg-white text-black border-white' : 'bg-ink-800 text-slate-200 border-ink-600'}`}>
                {f.name}
              </div>
            ))}
          </div>
        </div>
      )}
      {target && (
        <>
          <div className="absolute w-0.5 bg-cut shadow-[0_0_8px_rgb(var(--cut))]" style={{ left: target.x, top: target.rowTop - 4, height: target.rowH + 8 }} />
          <div className="absolute rounded-md border-2 border-cut/80 bg-cut/10" style={{ left: target.x, top: target.rowTop + 2, width: 80, height: Math.max(10, target.rowH - 4) }} />
        </>
      )}
      <div className="absolute -translate-x-1/2 -translate-y-[110%] flex flex-col items-center gap-1" style={{ left: x, top: y }}>
        <div className="w-20 h-14 rounded-lg overflow-hidden border-2 border-white shadow-2xl bg-ink-800 grid place-items-center text-2xl">
          {url ? <img src={url} className="w-full h-full object-cover" draggable={false} /> : asset.kind === 'audio' ? '♪' : '🎞'}
        </div>
        <div className="text-[11px] px-2 py-0.5 rounded bg-black/80 whitespace-nowrap" data-testid="drag-hint">
          {folder ? `In Ordner „${folder.name}“ legen` : target ? `${TRACK_NAME[target.track] ?? target.track} · ${fmtTime(target.time)}` : 'Auf eine Spur oder einen Ordner ziehen'}
        </div>
      </div>
    </div>
  );
}
