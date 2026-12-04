// Creator Memory: „Mein Stil“ ansehen, einzelne Einträge vergessen, alles löschen, auf das Projekt anwenden (mit Vorschau)
import { useEffect, useState } from 'react';
import { toast } from '../../store/uiStore';
import { useProject } from '../../store/projectStore';
import { stagePlan } from '../../store/planActions';
import { myStyle, setMemoryEnabled, learnAllProjects, forget, wipeMemory } from '../../store/memoryActions';
import { CATEGORIES, top, lookLabel, applyStyle, type Stats } from '../../ai/memory';

export default function MemoryTab({ onClose }: { onClose: () => void }) {
  const [m, setM] = useState<{ stats: Stats; projects: number; enabled: boolean } | null>(null);
  const load = () => myStyle().then(setM).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!m) return <div className="text-sm text-slate-400">…</div>;
  const s = m.stats;
  const any = CATEGORIES.some((c) => Object.keys(s[c.id]).length);

  const apply = async () => {
    let done: string[] = [];
    try {
      const plan = await stagePlan('Mein Stil', async () => { useProject.getState().commit((d) => { done = applyStyle(d, s); }); });
      if (!plan) toast('Dein Projekt nutzt deinen Stil schon', 'ok'); else { toast(done.join(' · '), 'ok'); onClose(); }
    } catch (e: any) { toast(String(e?.message || e), 'error'); }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="ki-memory">
      <p className="text-sm text-slate-300">easyCut merkt sich, welche Untertitel, Schriften, Übergänge, Musik und Looks du in deinen Projekten nutzt, und schlägt sie dir vor. Alles bleibt auf diesem Gerät.</p>
      <label className="flex items-center gap-2 text-sm min-h-[40px]">
        <input type="checkbox" className="w-5 h-5" checked={m.enabled} onChange={async (e) => { await setMemoryEnabled(e.target.checked); load(); }} data-testid="mem-enabled" />
        Gedächtnis eingeschaltet {m.enabled ? '' : '(es wird nichts Neues gelernt)'}
      </label>
      <div className="text-xs text-slate-400" data-testid="mem-count">Gelernt aus {m.projects} Projekt{m.projects === 1 ? '' : 'en'}{s.zoom[1] ? ` · ${Math.round((s.zoom[0] / s.zoom[1]) * 100)} % deiner Szenen haben Zoom/Bewegung` : ''}</div>
      {!any && <div className="text-sm text-slate-400" data-testid="mem-empty">Noch nichts gelernt. Bearbeite ein Projekt oder tippe auf „Aus allen Projekten lernen“.</div>}
      <div className="grid sm:grid-cols-2 gap-2">
        {CATEGORIES.filter((c) => Object.keys(s[c.id]).length).map((c) => (
          <div key={c.id} className="panel p-2.5" data-testid={`mem-cat-${c.id}`}>
            <div className="text-xs text-slate-400 mb-1">{c.label}</div>
            {top(s[c.id], 3).map(([k, n]) => (
              <div key={k} className="flex items-center gap-2 text-sm">
                <span className="flex-1 truncate">{c.id === 'subLooks' ? lookLabel(k) : k}</span>
                <span className="text-xs text-slate-500">{n}×</span>
                <button className="w-8 h-8 grid place-items-center rounded bg-ink-700 text-xs" aria-label="Vergessen" onClick={async () => { await forget(c.id, k); load(); }} data-testid="mem-forget">✕</button>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="opt-on col-span-2 !py-3" disabled={!any} onClick={apply} data-testid="mem-apply">✨ Meinen Stil auf dieses Projekt anwenden (mit Vorschau)</button>
        <button className="opt" onClick={async () => { const n = await learnAllProjects(); toast(`${n} Projekte durchgesehen`, 'ok'); load(); }} disabled={!m.enabled} data-testid="mem-learn">Aus allen Projekten lernen</button>
        <button className="opt" onClick={async () => { if (!confirm('Alles Gelernte löschen?')) return; await wipeMemory(); toast('Gedächtnis gelöscht'); load(); }} data-testid="mem-wipe">🗑 Alles löschen</button>
      </div>
      <p className="text-[11px] text-slate-500">Die KI-Regie startet bei neuen Projekten mit deinem häufigsten Schnitt-Stil und deiner Lieblings-Musikstimmung. Gelöschte Einträge bleiben vergessen.</p>
    </div>
  );
}
