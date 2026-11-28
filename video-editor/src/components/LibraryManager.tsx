import { useRef, useState } from 'react';
import Modal from './Modal';
import { db } from '../db/db';
import { useLive } from '../hooks/useLive';
import { importZip, importFiles, type ImportProgress } from '../library/importer';
import { installDemoPack } from '../library/demoPack';
import { deleteFile } from '../storage/files';
import { fmtBytes } from '../storage/persist';
import { toast } from '../store/uiStore';
import StorageBadge from './StorageBadge';

export default function LibraryManager({ onClose }: { onClose: () => void }) {
  const packs = useLive(() => db.packs.toArray(), [], []);
  const stats = useLive(async () => {
    const all = await db.assets.toArray();
    const by: Record<string, { n: number; size: number }> = {};
    for (const a of all) { const k = a.category; by[k] = by[k] || { n: 0, size: 0 }; by[k].n++; by[k].size += a.size || 0; }
    return by;
  }, [], {} as Record<string, { n: number; size: number }>);
  const [busy, setBusy] = useState<ImportProgress | null>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const doZip = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      for (const f of Array.from(files)) {
        setBusy({ phase: `${f.name}: Start`, done: 0, total: 1 });
        const n = await importZip(f, (p) => setBusy({ ...p, phase: `${f.name}: ${p.phase}` }));
        toast(`${n} Medien aus ${f.name} importiert`, 'ok');
      }
    } catch (e: any) {
      toast('Import fehlgeschlagen: ' + e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const removePack = async (id: string, name: string) => {
    if (!confirm(`Paket „${name}“ mit allen Dateien löschen? Projekte, die diese Medien nutzen, zeigen sie dann nicht mehr.`)) return;
    const items = await db.assets.where('pack').equals(id).toArray();
    let i = 0;
    for (const a of items) {
      await deleteFile(a.path);
      if (a.thumbPath) await deleteFile(a.thumbPath);
      if (++i % 50 === 0) setBusy({ phase: 'Löschen', done: i, total: items.length });
    }
    await db.assets.where('pack').equals(id).delete();
    await db.packs.delete(id);
    setBusy(null);
    toast('Paket gelöscht');
  };

  const label: Record<string, string> = { music: 'Musik', sfx: 'Soundeffekte', image: 'Bilder', overlay: 'Overlays', voice: 'Voiceover', user: 'Eigene Medien' };

  return (
    <Modal title="📦 Mediathek verwalten" onClose={busy ? undefined : onClose} wide>
      <div className="flex flex-col gap-5">
        <StorageBadge />
        <div className="grid sm:grid-cols-3 gap-3">
          <button className="btn-primary !py-4 flex-col" disabled={!!busy} onClick={() => zipRef.current?.click()} data-testid="import-zip">
            <span className="text-2xl">🗜️</span> ZIP-Paket importieren
          </button>
          <button className="btn !py-4 flex-col" disabled={!!busy} onClick={() => fileRef.current?.click()}>
            <span className="text-2xl">🖼️</span> Fotos / Videos / Audio
          </button>
          <button className="btn !py-4 flex-col" disabled={!!busy} data-testid="demo-pack"
            onClick={async () => {
              setBusy({ phase: 'Demo-Paket erzeugen', done: 0, total: 1 });
              try { await installDemoPack((d, t) => setBusy({ phase: 'Demo-Paket erzeugen', done: d, total: t })); toast('Demo-Paket installiert', 'ok'); }
              catch (e: any) { toast('Fehler: ' + e.message, 'error'); }
              setBusy(null);
            }}>
            <span className="text-2xl">✨</span> Demo-Paket erzeugen
          </button>
        </div>
        <input ref={zipRef} type="file" accept=".zip,application/zip" multiple hidden onChange={(e) => { doZip(e.target.files); e.target.value = ''; }} data-testid="zip-input" />
        <input ref={fileRef} type="file" accept="image/*,video/*,audio/*" multiple hidden onChange={async (e) => {
          const files = Array.from(e.target.files || []); e.target.value = '';
          if (!files.length) return;
          try { const r = await importFiles(files, 'auto', setBusy); toast(`${r.length} Dateien importiert`, 'ok'); } catch (err: any) { toast(err.message, 'error'); }
          setBusy(null);
        }} />

        {busy && (
          <div className="panel p-3">
            <div className="text-sm mb-2">{busy.phase} {busy.total > 1 && <span className="text-slate-400">({busy.phase.includes('Entpacken') ? `${fmtBytes(busy.done)} / ${fmtBytes(busy.total)}` : `${busy.done}/${busy.total}`})</span>}</div>
            <div className="h-2 bg-ink-600 rounded overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${busy.total ? (busy.done / busy.total) * 100 : 0}%` }} /></div>
            <p className="text-xs text-slate-400 mt-2">Bitte die App geöffnet lassen. Große Pakete (2 GB) brauchen einige Minuten.</p>
          </div>
        )}

        <div>
          <div className="label mb-2">Inhalt</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Object.entries(stats).map(([k, v]) => (
              <div key={k} className="panel px-3 py-2 text-sm"><b>{v.n}</b> {label[k] ?? k} <span className="text-slate-500 text-xs">· {fmtBytes(v.size)}</span></div>
            ))}
            {!Object.keys(stats).length && <div className="text-slate-500 text-sm">Noch leer.</div>}
          </div>
        </div>

        <div>
          <div className="label mb-2">Pakete</div>
          <div className="flex flex-col gap-2">
            {packs.map((p) => (
              <div key={p.id} className="panel px-3 py-2 flex items-center justify-between text-sm">
                <div><b>{p.name}</b> <span className="text-slate-500">· {p.count} Einträge · {new Date(p.importedAt).toLocaleDateString('de-DE')}</span></div>
                <button className="btn !py-1 hover:!bg-hot" disabled={!!busy} onClick={() => removePack(p.id, p.name)}>Löschen</button>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500">
          ZIP-Pakete erstellst du vor der Reise mit dem Asset-Downloader (siehe README). Die Datei <code>library.json</code> im Paket liefert Titel, Tags, Stimmung, Dauer, Quelle und Lizenz.
          Ein ZIP ohne library.json geht auch: Ordnernamen wie <code>music/episch/</code> oder <code>sfx/whoosh/</code> werden erkannt.
        </p>
      </div>
    </Modal>
  );
}
