import { removeLutPack } from '../library/lut';
import { useRef, useState } from 'react';
import Modal from './Modal';
import { db } from '../db/db';
import { useLive } from '../hooks/useLive';
import { importZip, importFiles, type ImportProgress } from '../library/importer';
import { installDemoPack } from '../library/demoPack';
import { countByCategory } from '../library/search';
import { createBackup, restoreBackup, checkMissing } from '../library/backup';
import { deleteFile } from '../storage/files';
import { fmtBytes } from '../storage/persist';
import { toast, useUI } from '../store/uiStore';
import StorageBadge from './StorageBadge';
import { CATALOG } from '../downloads/catalog';

const LABEL: Record<string, string> = { video: 'Videos', music: 'Musik', sfx: 'Soundeffekte', image: 'Bilder', overlay: 'Overlays', voice: 'Voiceover', user: 'Eigene Medien', transition: 'Übergangs-Masken' };

function Tile({ icon, label, onClick, disabled, testid, primary }: { icon: string; label: string; onClick: () => void; disabled?: boolean; testid?: string; primary?: boolean }) {
  return (
    <button className={`${primary ? 'btn-primary' : 'btn'} !py-3 flex-col min-h-[76px] !rounded-2xl`} disabled={disabled} onClick={onClick} data-testid={testid}>
      <span className="text-2xl">{icon}</span>{label}
    </button>
  );
}

export default function LibraryManager({ onClose }: { onClose: () => void }) {
  const packs = useLive(() => db.packs.toArray(), [], []);
  const stats = useLive(() => countByCategory(), [], {} as Record<string, { n: number; bytes: number }>);
  const [busy, setBusy] = useState<ImportProgress | null>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const maxBytes = Math.max(1, ...Object.values(stats).map((s) => s.bytes));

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
    } finally { setBusy(null); }
  };

  const removePack = async (id: string, name: string) => {
    if (!confirm(`„${name}“ mit allen Dateien löschen? Projekte, die diese Medien nutzen, zeigen sie dann nicht mehr.`)) return;
    if (id === 'gen-looks') { const n = await removeLutPack(id); await db.packs.delete(id); toast(`${n} Looks gelöscht`, 'ok'); return; }
    const coll = db.assets.where('pack').equals(id);
    const total = await coll.count();
    let i = 0;
    await coll.each(async (a) => {
      await deleteFile(a.path);
      if (a.thumbPath) await deleteFile(a.thumbPath);
      if (++i % 50 === 0) setBusy({ phase: 'Löschen', done: i, total });
    });
    const ids = await db.assets.where('pack').equals(id).primaryKeys();
    await db.peaks.bulkDelete(ids as string[]);
    await db.assets.where('pack').equals(id).delete();
    if (id.startsWith('dl-')) { const pk = new Set(CATALOG.filter((p) => `dl-${p.category}` === id).map((p) => p.id)); await db.dlItems.filter((r) => pk.has(r.pkg)).delete(); }
    await db.packs.delete(id);
    setBusy(null);
    toast('Gelöscht');
  };

  const backup = async (withMedia: boolean) => {
    setBusy({ phase: 'Sicherung wird erstellt …', done: 0, total: 1 });
    try {
      const blob = await createBackup(withMedia, (s) => setBusy({ phase: s, done: 0, total: 1 }));
      const name = `seacut-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      const file = new File([blob], name, { type: 'application/zip' });
      if ((navigator as any).canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name }).catch(() => {});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); }
      toast(`Sicherung erstellt (${fmtBytes(blob.size)})`, 'ok');
    } catch (e: any) { toast('Sicherung fehlgeschlagen: ' + e.message, 'error'); }
    setBusy(null);
  };

  return (
    <Modal title="📦 Mediathek & Speicher" onClose={busy ? undefined : onClose} wide>
      <div className="flex flex-col gap-5" data-testid="library-manager">
        <StorageBadge />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <Tile primary icon="⬇️" label="Download-Center" disabled={!!busy} onClick={() => { onClose(); useUI.getState().setModal('downloads'); }} testid="open-downloads" />
          <Tile icon="🗜️" label="ZIP-Paket importieren" disabled={!!busy} onClick={() => zipRef.current?.click()} testid="import-zip" />
          <Tile icon="🖼️" label="Fotos / Videos / Audio" disabled={!!busy} onClick={() => fileRef.current?.click()} />
          <Tile icon="✨" label="Demo-Paket erzeugen" disabled={!!busy} testid="demo-pack" onClick={async () => {
            setBusy({ phase: 'Demo-Paket erzeugen', done: 0, total: 1 });
            try { await installDemoPack((d, t) => setBusy({ phase: 'Demo-Paket erzeugen', done: d, total: t })); toast('Demo-Paket installiert', 'ok'); }
            catch (e: any) { toast('Fehler: ' + e.message, 'error'); }
            setBusy(null);
          }} />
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
            <p className="text-xs text-slate-400 mt-2">Bitte die App geöffnet lassen.</p>
          </div>
        )}

        <div>
          <div className="label mb-2">Belegung pro Kategorie</div>
          <div className="flex flex-col gap-1.5" data-testid="storage-overview">
            {Object.entries(stats).sort((a, b) => b[1].bytes - a[1].bytes).map(([k, v]) => (
              <div key={k} className="text-sm">
                <div className="flex justify-between"><span>{LABEL[k] ?? k} <span className="text-slate-500">· {v.n.toLocaleString('de-DE')}</span></span><b>{fmtBytes(v.bytes)}</b></div>
                <div className="h-1.5 bg-ink-600 rounded overflow-hidden"><div className="h-full bg-accent" style={{ width: `${(v.bytes / maxBytes) * 100}%` }} /></div>
              </div>
            ))}
            {!Object.keys(stats).length && <div className="text-slate-500 text-sm">Noch leer.</div>}
          </div>
        </div>

        <div>
          <div className="label mb-2">Pakete</div>
          <div className="flex flex-col gap-2">
            {packs.map((p) => (
              <div key={p.id} className="panel px-3 py-2 flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0"><b className="truncate block">{p.name}</b><span className="text-slate-500 text-xs">{p.count.toLocaleString('de-DE')} Einträge{p.bytes ? ` · ${fmtBytes(p.bytes)}` : ''} · {new Date(p.importedAt).toLocaleDateString('de-DE')}</span></div>
                <button className="opt shrink-0 active:!bg-hot" disabled={!!busy} onClick={() => removePack(p.id, p.name)}>Löschen</button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="label mb-2">Sicherung</div>
          <p className="text-xs text-slate-400 mb-2">iOS kann App-Daten löschen, wenn der Speicher knapp wird. Sichere deshalb regelmäßig Projekte und Mediathek-Daten in die Dateien-App.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Tile icon="💾" label="Sichern (Daten)" disabled={!!busy} onClick={() => backup(false)} testid="backup" />
            <Tile icon="🎙️" label="Sichern + eigene Medien" disabled={!!busy} onClick={() => backup(true)} />
            <Tile icon="♻️" label="Wiederherstellen" disabled={!!busy} onClick={() => restoreRef.current?.click()} />
            <Tile icon="🔍" label="Dateien prüfen" disabled={!!busy} onClick={async () => {
              setBusy({ phase: 'Prüfe Dateien …', done: 0, total: 1 });
              const r = await checkMissing((d, t) => setBusy({ phase: 'Prüfe Dateien …', done: d, total: t }));
              setBusy(null);
              if (!r.missing.length) toast(`Alle ${r.total.toLocaleString('de-DE')} Dateien vorhanden`, 'ok');
              else if (confirm(`${r.missing.length} von ${r.total} Dateien fehlen (z. B. von iOS gelöscht). Einträge aus der Mediathek entfernen? Pakete kannst du danach erneut importieren bzw. laden.`)) {
                await db.assets.bulkDelete(r.missing.map((a) => a.id));
                toast('Fehlende Einträge entfernt');
              }
            }} />
          </div>
          <input ref={restoreRef} type="file" accept=".zip,.json,application/zip,application/json" hidden data-testid="restore-input" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            setBusy({ phase: 'Wiederherstellen …', done: 0, total: 1 });
            try { const r = await restoreBackup(f, (s) => setBusy({ phase: s, done: 0, total: 1 })); toast(`Wiederhergestellt: ${r.projects} Projekte, ${r.assets} Einträge, ${r.files} Dateien`, 'ok'); }
            catch (err: any) { toast('Wiederherstellen fehlgeschlagen: ' + err.message, 'error'); }
            setBusy(null);
          }} />
        </div>
      </div>
    </Modal>
  );
}
