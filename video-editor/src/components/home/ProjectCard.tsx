import { useState } from 'react';
import { db } from '../../db/db';
import { duplicateProject, deleteProject, projectDuration, restoreVersion, useProject } from '../../store/projectStore';
import { exportProjectPackage } from '../../library/projectPackage';
import { fmtTime } from '../format';
import { toast } from '../../store/uiStore';
import Modal from '../Modal';
import type { Project, ProjectVersion } from '../../types';

export async function shareOrDownload(file: File) {
  const nav = navigator as any;
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: file.name }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function Versions({ p, onClose }: { p: Project; onClose: () => void }) {
  const [list, setList] = useState<ProjectVersion[] | null>(null);
  if (!list) db.versions.where('projectId').equals(p.id).reverse().sortBy('at').then(setList);
  return (
    <Modal title={`🕘 Sicherungsstände – ${p.name}`} onClose={onClose}>
      <div className="flex flex-col gap-2" data-testid="versions">
        <p className="text-xs text-slate-400">SeaCut speichert beim Arbeiten alle paar Minuten automatisch einen Stand (max. 20). Tippe auf „Zurückholen“, um zu einem älteren Stand zu springen – der aktuelle wird vorher gesichert.</p>
        {list?.length === 0 && <div className="text-sm text-slate-400">Noch keine Sicherungsstände.</div>}
        {list?.map((v) => (
          <div key={v.id} className="panel px-3 py-2 flex items-center justify-between gap-2">
            <div className="text-sm">{new Date(v.at).toLocaleString('de-DE')}<div className="text-[11px] text-slate-500">{v.data.clips.length} Clips · {fmtTime(projectDuration(v.data))}</div></div>
            <button className="opt" onClick={async () => {
              await useProject.getState().open(p);
              await restoreVersion(v.id!);
              toast('Stand zurückgeholt', 'ok');
            }}>Zurückholen</button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export default function ProjectCard({ p, small }: { p: Project; small?: boolean }) {
  const open = useProject((s) => s.open);
  const [menu, setMenu] = useState(false);
  const [versions, setVersions] = useState(false);
  const ratio = `${p.data.width}/${p.data.height}`;
  const act = (fn: () => any) => async () => { setMenu(false); try { await fn(); } catch (e: any) { toast(String(e?.message || e), 'error'); } };
  return (
    <div className={`panel overflow-hidden flex flex-col relative ${small ? 'w-28 shrink-0' : ''}`} data-testid="project-card">
      <button className="bg-ink-950 relative w-full" style={{ aspectRatio: small ? '9/16' : ratio, maxHeight: 260 }} onClick={() => open(p)}>
        {p.thumb ? <img src={p.thumb} className="w-full h-full object-cover" /> : <div className="absolute inset-0 grid place-items-center text-4xl text-ink-500">🎬</div>}
        <span className="absolute bottom-1.5 right-1.5 chip !bg-black/70">{fmtTime(projectDuration(p.data))}</span>
        {p.archived && <span className="absolute top-1.5 left-1.5 chip !bg-black/70">Archiv</span>}
      </button>
      <div className="p-2 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate" title={p.name}>{p.name}</div>
          {!small && <div className="text-[11px] text-slate-500">{new Date(p.updatedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</div>}
        </div>
        <button className="w-8 h-8 -mr-1 rounded-lg hover:bg-ink-700 text-lg leading-none" onClick={() => setMenu(true)} aria-label="Mehr" data-testid="project-menu">⋯</button>
      </div>
      {menu && (
        <Modal title={p.name} onClose={() => setMenu(false)}>
          <div className="flex flex-col gap-1.5" data-testid="project-actions">
            <button className="opt !justify-start" onClick={act(() => open(p))}>▶ Öffnen</button>
            <button className="opt !justify-start" data-testid="pa-rename" onClick={act(async () => { const n = prompt('Neuer Name', p.name)?.trim(); if (n) await db.projects.update(p.id, { name: n }); })}>✎ Umbenennen</button>
            <button className="opt !justify-start" data-testid="pa-duplicate" onClick={act(async () => { await duplicateProject(p.id); toast('Projekt dupliziert', 'ok'); })}>⧉ Duplizieren</button>
            <button className="opt !justify-start" data-testid="pa-archive" onClick={act(async () => { await db.projects.update(p.id, { archived: !p.archived }); toast(p.archived ? 'Zurückgeholt' : 'Archiviert', 'ok'); })}>{p.archived ? '↩ Aus dem Archiv holen' : '🗄 Archivieren'}</button>
            <button className="opt !justify-start" data-testid="pa-export" onClick={act(async () => { toast('Paket wird erstellt …'); await shareOrDownload(await exportProjectPackage(p.id)); })}>📤 Als Projektpaket exportieren (.seacut)</button>
            <button className="opt !justify-start" onClick={act(async () => { toast('Paket mit allen Medien wird erstellt …'); await shareOrDownload(await exportProjectPackage(p.id, true)); })}>📦 Paket inkl. aller Medien</button>
            <button className="opt !justify-start" data-testid="pa-versions" onClick={act(() => setVersions(true))}>🕘 Sicherungsstände</button>
            <button className="opt !justify-start !text-hot" data-testid="pa-delete" onClick={act(async () => { if (confirm(`„${p.name}“ wirklich löschen?`)) { await deleteProject(p.id); toast('Gelöscht', 'ok'); } })}>🗑 Löschen</button>
          </div>
        </Modal>
      )}
      {versions && <Versions p={p} onClose={() => setVersions(false)} />}
    </div>
  );
}
