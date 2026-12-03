import { useState } from 'react';
import { TEMPLATES, TEMPLATE_CATEGORIES, templateClips, applyFilterToVideos, type Template } from '../store/templates';
import { createProject, useProject } from '../store/projectStore';
import { db } from '../db/db';
import { toast, useUI } from '../store/uiStore';
import { useLive } from '../hooks/useLive';
import { insertTemplate, projectFromTemplate } from '../library/userLib';
import type { UserItemRow } from '../db/db';

/** Vorlagen-Liste. mode „new“: neues Projekt; „insert“: am Abspielkopf ins aktuelle Projekt */
export default function TemplatePicker({ mode, onDone }: { mode: 'new' | 'insert'; onDone?: () => void }) {
  const mine = useLive(() => db.userItems.where('kind').equals('template').reverse().sortBy('createdAt'), [], [] as UserItemRow[]);
  const [cat, setCat] = useState<string>('all');
  const useMine = async (it: UserItemRow) => {
    if (mode === 'new') await projectFromTemplate(it.data, it.name);
    else insertTemplate(it.data, it.name);
    onDone?.();
  };
  const use = async (tpl: Template) => {
    if (mode === 'new') {
      const p = await createProject(tpl.label + ' ' + new Date().toLocaleDateString('de-DE'));
      const { clips, missing } = await templateClips(tpl, 0);
      p.data.clips = clips;
      p.data.ducking.enabled = true;
      await db.projects.put(p);
      useProject.getState().open(p);
      if (missing.length) toast(`Fehlt in der Mediathek: ${missing.join(', ')}`);
      toast('Vorlage geladen – füge jetzt Bilder/Videos hinzu', 'ok');
      useUI.getState().setPanel('library');
    } else {
      const st = useProject.getState();
      const { clips, missing } = await templateClips(tpl, st.time);
      st.commit((d) => { d.clips.push(...clips); applyFilterToVideos(d, tpl.filter); });
      if (missing.length) toast(`Fehlt: ${missing.join(', ')}`);
      toast('Vorlage eingefügt', 'ok');
    }
    onDone?.();
  };
  return (
    <div className="flex flex-col gap-2 p-1" data-testid="templates">
      <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
        {mine.length > 0 && <button className={cat === 'mine' ? 'opt-on' : 'opt'} onClick={() => setCat('mine')} data-testid="tplcat-mine">⭐ Meine ({mine.length})</button>}
        <button className={cat === 'all' ? 'opt-on' : 'opt'} onClick={() => setCat('all')}>Alle ({TEMPLATES.length})</button>
        {TEMPLATE_CATEGORIES.map((c) => <button key={c} className={cat === c ? 'opt-on' : 'opt'} onClick={() => setCat(c)} data-testid={`tplcat-${c}`}>{c}</button>)}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(cat === 'mine' || cat === 'all') && mine.map((it) => (
          <button key={it.id} className="panel p-3 text-left flex gap-3 items-center min-h-[64px] active:border-accent" onClick={() => useMine(it)} data-testid="tpl-mine-item">
            <span className="text-3xl emoji-mono">⭐</span>
            <div><div className="font-semibold text-sm">{it.name}</div><div className="text-xs text-slate-400">Meine Vorlage · {it.data.clips?.length ?? 0} Clips{it.data.project ? ' · ganzes Projekt' : ''}</div></div>
          </button>
        ))}
        {cat !== 'mine' && TEMPLATES.filter((t) => cat === 'all' || t.category === cat).map((t) => (
          <button key={t.id} className="panel p-3 text-left flex gap-3 items-center min-h-[64px] active:border-accent" onClick={() => use(t)} data-testid={`tpl-${t.id}`}>
            <span className="text-3xl">{t.icon}</span>
            <div><div className="font-semibold text-sm">{t.label}</div><div className="text-xs text-slate-400">{t.desc}</div></div>
          </button>
        ))}
      </div>
    </div>
  );
}
