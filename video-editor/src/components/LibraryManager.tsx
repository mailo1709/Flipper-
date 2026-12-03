// Data Center: Überblick, Medien verwalten, Materialien erzeugen, Importieren, Sicherung
import { removeLutPack } from '../library/lut';
import { useRef, useState } from 'react';
import Modal from './Modal';
import { db } from '../db/db';
import { useLive } from '../hooks/useLive';
import { importZip, importFiles, type ImportProgress } from '../library/importer';
import { installDemoPack } from '../library/demoPack';
import { countByCategory } from '../library/search';
import { createBackup, restoreBackup, checkMissing } from '../library/backup';
import { deleteAssets } from '../library/manage';
import { findDuplicates, removeDuplicates } from '../library/duplicates';
import { fmtBytes } from '../storage/persist';
import { toast, useUI } from '../store/uiStore';
import StorageBadge from './StorageBadge';
import GeneratorSection from './GeneratorSection';
import AssetBrowser from './library/AssetBrowser';
import { CATALOG } from '../downloads/catalog';
import { RECOMMENDED } from '../downloads/recommended';
import type { AssetCategory } from '../types';

const LABEL: Record<string, string> = { video: 'Videos', music: 'Musik', sfx: 'Soundeffekte', image: 'Bilder & Sticker', overlay: 'Overlays', voice: 'Voiceover', user: 'Eigene Medien', transition: 'Übergangs-Masken' };
const CATS: AssetCategory[] = ['user', 'video', 'image', 'overlay', 'music', 'sfx', 'voice'];
type Tab = 'overview' | 'manage' | 'create' | 'import' | 'backup';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Übersicht' }, { id: 'manage', label: 'Verwalten' }, { id: 'create', label: 'Erzeugen' }, { id: 'import', label: 'Importieren' }, { id: 'backup', label: 'Sicherung' },
];

function Tile({ icon, label, onClick, disabled, testid, primary }: { icon: string; label: string; onClick: () => void; disabled?: boolean; testid?: string; primary?: boolean }) {
  return (
    <button className={`${primary ? 'btn-primary' : 'btn'} !py-3 flex-col min-h-[76px] !rounded-2xl`} disabled={disabled} onClick={onClick} data-testid={testid}>
      <span className="text-2xl">{icon}</span>{label}
    </button>
  );
}
const Hint = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-slate-400 leading-relaxed">{children}</p>;

export default function LibraryManager({ onClose, initialTab = 'overview' }: { onClose: () => void; initialTab?: Tab }) {
  const packs = useLive(() => db.packs.toArray(), [], []);
  const stats = useLive(() => countByCategory(), [], {} as Record<string, { n: number; bytes: number }>);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [cat, setCat] = useState<AssetCategory>('user');
  const [busy, setBusy] = useState<ImportProgress | null>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const maxBytes = Math.max(1, ...Object.values(stats).map((s) => s.bytes));
  const total = Object.values(stats).reduce((a, s) => ({ n: a.n + s.n, bytes: a.bytes + s.bytes }), { n: 0, bytes: 0 });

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
  const doFiles = async (list: FileList | null) => {
    const files = Array.from(list || []).filter((f) => /^(image|video|audio)\//.test(f.type) || /\.(mp3|m4a|wav|ogg|aac|mp4|mov|webm|png|jpe?g|webp|gif|heic)$/i.test(f.name));
    if (!files.length) { toast('Keine Fotos, Videos oder Audiodateien gefunden', 'info'); return; }
    try { const r = await importFiles(files, 'auto', setBusy); toast(`${r.length} Dateien importiert`, 'ok'); } catch (err: any) { toast(err.message, 'error'); }
    setBusy(null);
  };

  const removePack = async (id: string, name: string) => {
    if (!confirm(`„${name}“ mit allen Dateien löschen? Projekte, die diese Medien nutzen, zeigen sie dann nicht mehr.`)) return;
    if (id === 'gen-looks') { const n = await removeLutPack(id); await db.packs.delete(id); toast(`${n} Looks gelöscht`, 'ok'); return; }
    const ids = (await db.assets.where('pack').equals(id).primaryKeys()) as string[];
    await deleteAssets(ids, (d, t) => setBusy({ phase: 'Löschen', done: d, total: t }));
    if (id.startsWith('dl-')) { const pk = new Set(CATALOG.filter((p) => `dl-${p.category}` === id).map((p) => p.id)); await db.dlItems.filter((r) => pk.has(r.pkg)).delete(); }
    await db.packs.delete(id);
    setBusy(null);
    toast('Gelöscht');
  };

  const backup = async (withMedia: boolean) => {
    setBusy({ phase: 'Sicherung wird erstellt …', done: 0, total: 1 });
    try {
      const blob = await createBackup(withMedia, (s) => setBusy({ phase: s, done: 0, total: 1 }));
      const name = `easycut-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      const file = new File([blob], name, { type: 'application/zip' });
      if ((navigator as any).canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name }).catch(() => {});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); }
      toast(`Sicherung erstellt (${fmtBytes(blob.size)})`, 'ok');
    } catch (e: any) { toast('Sicherung fehlgeschlagen: ' + e.message, 'error'); }
    setBusy(null);
  };

  return (
    <Modal title="🗂 Data Center" onClose={busy ? undefined : onClose} wide>
      <div className="flex flex-col gap-4" data-testid="library-manager">
        <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1 -mx-1 px-1">
          {TABS.map((t) => <button key={t.id} className={tab === t.id ? 'opt-on shrink-0' : 'opt shrink-0'} onClick={() => setTab(t.id)} data-testid={`dc-tab-${t.id}`}>{t.label}</button>)}
        </div>

        {/* immer vorhanden, damit Importe aus jedem Bereich funktionieren */}
        <input ref={zipRef} type="file" accept=".zip,application/zip" multiple hidden onChange={(e) => { doZip(e.target.files); e.target.value = ''; }} data-testid="zip-input" />
        <input ref={fileRef} type="file" accept="image/*,video/*,audio/*" multiple hidden onChange={(e) => { const l = e.target.files; doFiles(l).finally(() => { e.target.value = ''; }); }} data-testid="dc-file-input" />
        <input ref={dirRef} type="file" multiple hidden {...{ webkitdirectory: '', directory: '' } as any} onChange={(e) => { const l = e.target.files; doFiles(l).finally(() => { e.target.value = ''; }); }} data-testid="dc-dir-input" />

        {busy && (
          <div className="panel p-3">
            <div className="text-sm mb-2">{busy.phase} {busy.total > 1 && <span className="text-slate-400">({busy.phase.includes('Entpacken') ? `${fmtBytes(busy.done)} / ${fmtBytes(busy.total)}` : `${busy.done}/${busy.total}`})</span>}</div>
            <div className="h-2 bg-ink-600 rounded overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${busy.total ? (busy.done / busy.total) * 100 : 0}%` }} /></div>
            <p className="text-xs text-slate-400 mt-2">Bitte die App geöffnet lassen.</p>
          </div>
        )}

        {tab === 'overview' && (
          <>
            <StorageBadge />
            <div className="panel p-3 text-sm" data-testid="dc-total">Insgesamt <b>{total.n.toLocaleString('de-DE')}</b> Medien · <b>{fmtBytes(total.bytes)}</b></div>
            <div>
              <div className="label mb-2">Belegung pro Kategorie</div>
              <div className="flex flex-col gap-1.5" data-testid="storage-overview">
                {Object.entries(stats).sort((a, b) => b[1].bytes - a[1].bytes).map(([k, v]) => (
                  <button key={k} className="text-sm text-left" onClick={() => { if (CATS.includes(k as AssetCategory)) { setCat(k as AssetCategory); setTab('manage'); } }}>
                    <div className="flex justify-between"><span>{LABEL[k] ?? k} <span className="text-slate-500">· {v.n.toLocaleString('de-DE')}</span></span><b>{fmtBytes(v.bytes)}</b></div>
                    <div className="h-1.5 bg-ink-600 rounded overflow-hidden"><div className="h-full bg-accent" style={{ width: `${(v.bytes / maxBytes) * 100}%` }} /></div>
                  </button>
                ))}
                {!Object.keys(stats).length && <div className="text-slate-500 text-sm">Noch leer. Unter „Erzeugen“ kannst du sofort ohne Internet Material anlegen.</div>}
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
          </>
        )}

        {tab === 'manage' && (
          <>
            <Hint>Hier räumst du auf: <b>Auswählen</b> antippen, dann mehrere Medien markieren und gemeinsam löschen, umbenennen oder ersetzen. Mit <b>⋯</b> an einem Medium öffnest du alle Einzel-Optionen. Oben rechts kannst du sortieren (Name, neu, groß, lang …).</Hint>
            <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
              {CATS.map((c) => <button key={c} className={cat === c ? 'opt-on shrink-0' : 'opt shrink-0'} onClick={() => setCat(c)} data-testid={`dc-cat-${c}`}>{LABEL[c]}</button>)}
            </div>
            <div className="h-[62vh] min-h-[320px] -mx-2" data-testid="dc-browser">
              <AssetBrowser key={cat} category={cat} onManage={() => setTab('import')} />
            </div>
          </>
        )}

        {tab === 'create' && (
          <>
            <Hint>easyCut kann viel Material <b>selbst berechnen</b> – ganz ohne Internet und ohne Lizenzsorgen, alles gehört dir. Tippe bei einem Paket auf <b>„Probe (12)“</b>, um erst mal reinzuschauen, oder auf <b>„Alle erzeugen“</b>. Das dauert je nach Paket ein paar Minuten; die App muss dabei offen bleiben.</Hint>
            <Tile icon="✨" label="Kleines Demo-Paket erzeugen" disabled={!!busy} testid="demo-pack" onClick={async () => {
              setBusy({ phase: 'Demo-Paket erzeugen', done: 0, total: 1 });
              try { await installDemoPack((d, t) => setBusy({ phase: 'Demo-Paket erzeugen', done: d, total: t })); toast('Demo-Paket installiert', 'ok'); }
              catch (e: any) { toast('Fehler: ' + e.message, 'error'); }
              setBusy(null);
            }} />
            <GeneratorSection />
          </>
        )}

        {tab === 'import' && (
          <>
            <Hint>Eigene Dateien holst du so rein: <b>Dateien</b> für einzelne Fotos, Videos oder Musik; <b>Ordner</b> für einen ganzen Ordner auf einmal; <b>ZIP-Paket</b> für heruntergeladene Pakete. easyCut erkennt selbst, ob es Musik, Geräusch, Video oder Bild ist, und sortiert es ein.</Hint>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Tile primary icon="🖼️" label="Dateien" disabled={!!busy} onClick={() => fileRef.current?.click()} testid="dc-import-files" />
              <Tile icon="📁" label="Ganzer Ordner" disabled={!!busy} onClick={() => dirRef.current?.click()} testid="dc-import-dir" />
              <Tile icon="🗜️" label="ZIP-Paket" disabled={!!busy} onClick={() => zipRef.current?.click()} testid="import-zip" />
              <Tile icon="⬇️" label="Download-Center" disabled={!!busy} onClick={() => { onClose(); useUI.getState().setModal('downloads'); }} testid="open-downloads" />
            </div>
            <div>
              <div className="label mb-2">Empfohlene kostenlose Quellen</div>
              <Hint>Diese Seiten bieten Material, das du kostenlos und rechtlich sicher (auch für TikTok) nutzen darfst. Lade dort herunter (am besten im WLAN vor der Reise), dann hier importieren.</Hint>
              <div className="flex flex-col gap-2 mt-2" data-testid="dc-recommended">
                {RECOMMENDED.map((r) => (
                  <div key={r.id} className="panel p-3 text-sm flex flex-col gap-1" data-testid={`rec-${r.id}`}>
                    <div className="flex items-center justify-between gap-2"><b>{r.name}</b><a className="opt !min-h-[32px] !text-xs shrink-0" href={r.url} target="_blank" rel="noopener noreferrer">Öffnen ↗</a></div>
                    <div className="text-slate-300 text-xs">{r.what}</div>
                    <div className="text-[11px] text-slate-500">Lizenz: {r.license}</div>
                    <div className="text-[11px] text-accent">Danach: {r.where}</div>
                    {r.tip && <div className="text-[11px] text-slate-500">Tipp: {r.tip}</div>}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'backup' && (
          <>
            <Hint>iOS kann App-Daten löschen, wenn der Speicher knapp wird. Sichere deshalb regelmäßig Projekte und Mediathek-Daten in die Dateien-App.</Hint>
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
              <Tile icon="👯" label="Doppelte suchen" disabled={!!busy} testid="dc-dupes" onClick={async () => {
                setBusy({ phase: 'Suche doppelte Dateien …', done: 0, total: 1 });
                try {
                  const g = await findDuplicates((d, t) => setBusy({ phase: 'Suche doppelte Dateien …', done: d, total: t }));
                  setBusy(null);
                  const n = g.reduce((t, x) => t + x.length - 1, 0);
                  const bytes = g.reduce((t, x) => t + x.slice(1).reduce((u, a) => u + (a.size ?? 0), 0), 0);
                  if (!n) { toast('Keine doppelten Dateien gefunden', 'ok'); return; }
                  const ex = g.slice(0, 3).map((x) => `• ${x[0].title} (${x.length}×)`).join('\n');
                  if (confirm(`${n} doppelte Datei${n > 1 ? 'en' : ''} gefunden${bytes ? ` (${fmtBytes(bytes)})` : ''}:\n${ex}${g.length > 3 ? '\n…' : ''}\n\nKopien löschen? Das älteste Exemplar bleibt, Projekte werden darauf umgestellt.`)) {
                    const k = await removeDuplicates(g);
                    toast(`${k} Kopien gelöscht`, 'ok');
                  }
                } catch (err: any) { toast(String(err?.message || err), 'error'); }
                setBusy(null);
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
          </>
        )}
      </div>
    </Modal>
  );
}
