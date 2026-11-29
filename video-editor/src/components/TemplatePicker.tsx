import { useState } from 'react';
import { TEMPLATES, TEMPLATE_CATEGORIES, templateClips, applyFilterToVideos, type Template } from '../store/templates';
import { createProject, useProject } from '../store/projectStore';
import { db } from '../db/db';
import { toast, useUI } from '../store/uiStore';

/** Vorlagen-Liste. mode „new“: neues Projekt; „insert“: am Abspielkopf ins aktuelle Projekt */
export default function TemplatePicker({ mode, onDone }: { mode: 'new' | 'insert'; onDone?: () => void }) {
  const [cat, setCat] = useState<string>('all');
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
        <button className={cat === 'all' ? 'opt-on' : 'opt'} onClick={() => setCat('all')}>Alle ({TEMPLATES.length})</button>
        {TEMPLATE_CATEGORIES.map((c) => <button key={c} className={cat === c ? 'opt-on' : 'opt'} onClick={() => setCat(c)} data-testid={`tplcat-${c}`}>{c}</button>)}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {TEMPLATES.filter((t) => cat === 'all' || t.category === cat).map((t) => (
          <button key={t.id} className="panel p-3 text-left flex gap-3 items-center min-h-[64px] active:border-accent" onClick={() => use(t)} data-testid={`tpl-${t.id}`}>
            <span className="text-3xl">{t.icon}</span>
            <div><div className="font-semibold text-sm">{t.label}</div><div className="text-xs text-slate-400">{t.desc}</div></div>
          </button>
        ))}
      </div>
    </div>
  );
}
