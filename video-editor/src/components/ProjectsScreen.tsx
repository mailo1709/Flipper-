import { useState } from 'react';
import { db } from '../db/db';
import { useLive } from '../hooks/useLive';
import { createProject, duplicateProject, useProject, projectDuration } from '../store/projectStore';
import StorageBadge from './StorageBadge';
import LibraryManager from './LibraryManager';
import TemplatePicker from './TemplatePicker';
import Modal from './Modal';
import { fmtTime } from './format';
import { useUI } from '../store/uiStore';
import { APP_VERSION, BUILD_DATE } from '../pwa';

export default function ProjectsScreen() {
  const projects = useLive(() => db.projects.orderBy('updatedAt').reverse().toArray(), [], []);
  const open = useProject((s) => s.open);
  const [manage, setManage] = useState(false);
  const [tpl, setTpl] = useState(false);
  const counts = useLive(async () => ({ assets: await db.assets.count() }), [], { assets: 0 });
  const toast = useUI((s) => s.toast);

  const newProject = async () => {
    const p = await createProject(`Video ${new Date().toLocaleDateString('de-DE')} ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
    open(p);
  };

  return (
    <div className="flex-1 overflow-y-auto" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="max-w-6xl mx-auto p-4 sm:p-6 flex flex-col gap-5">
        <header className="flex flex-wrap items-center gap-4 justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-fuchsia-500 grid place-items-center text-2xl font-black text-ink-950">S</div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">SeaCut</h1>
              <p className="text-slate-400 text-sm">Offline-Video-Editor für TikTok-Storys</p>
            </div>
          </div>
          <StorageBadge />
        </header>

        <div className="flex flex-wrap gap-3">
          <button className="btn-primary !px-5 !py-3 !text-base" onClick={newProject} data-testid="new-project">＋ Neues Projekt</button>
          <button className="btn !px-5 !py-3 !text-base" onClick={() => setTpl(true)} data-testid="from-template">📝 Aus Vorlage</button>
          <button className="btn !px-5 !py-3 !text-base" onClick={() => setManage(true)} data-testid="manage-library">📦 Mediathek ({counts.assets.toLocaleString('de-DE')})</button>
          <button className="btn !px-5 !py-3 !text-base" onClick={() => useUI.getState().setModal('downloads')} data-testid="open-downloads-home">⬇️ Download-Center</button>
        </div>

        {projects.length === 0 ? (
          <div className="panel p-10 text-center text-slate-400">
            Noch keine Projekte. Tippe auf <b className="text-white">„Neues Projekt“</b>.
            {counts.assets === 0 && <p className="mt-2">Tipp: Unter „Mediathek verwalten“ kannst du deine ZIP-Pakete importieren oder ein Demo-Paket erzeugen.</p>}
          </div>
        ) : (
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            {projects.map((p) => (
              <div key={p.id} className="panel overflow-hidden flex flex-col group" data-testid="project-card">
                <button className="aspect-[9/16] bg-ink-950 relative" onClick={() => open(p)}>
                  {p.thumb ? <img src={p.thumb} className="w-full h-full object-cover" /> : <div className="absolute inset-0 grid place-items-center text-4xl text-ink-500">🎬</div>}
                  <span className="absolute bottom-2 right-2 chip !bg-black/70">{fmtTime(projectDuration(p.data))}</span>
                </button>
                <div className="p-2 flex flex-col gap-1">
                  <div className="text-sm font-semibold truncate" title={p.name}>{p.name}</div>
                  <div className="text-[11px] text-slate-500">{new Date(p.updatedAt).toLocaleString('de-DE')}</div>
                  <div className="flex gap-1 mt-1">
                    <button className="btn !px-2 !py-1 !text-xs" onClick={async () => { await duplicateProject(p.id); toast('Projekt dupliziert', 'ok'); }}>Duplizieren</button>
                    <button className="btn !px-2 !py-1 !text-xs" onClick={async () => { const n = prompt('Neuer Name', p.name); if (n) await db.projects.update(p.id, { name: n }); }}>✎</button>
                    <button className="btn !px-2 !py-1 !text-xs hover:!bg-hot" onClick={async () => { if (confirm(`„${p.name}“ löschen?`)) await db.projects.delete(p.id); }}>🗑</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <footer className="text-center text-[11px] text-slate-500 pt-4" data-testid="version">SeaCut v{APP_VERSION} · {BUILD_DATE} · offline, ohne Konto, ohne Tracking</footer>
      </div>
      {manage && <LibraryManager onClose={() => setManage(false)} />}
      {tpl && <Modal title="📝 Storytelling-Vorlagen" onClose={() => setTpl(false)}><TemplatePicker mode="new" onDone={() => setTpl(false)} /></Modal>}
    </div>
  );
}
