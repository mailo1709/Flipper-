import { useState } from 'react';
import type { AssetCategory } from '../types';
import { addText, setTransition } from '../store/actions';
import { useUI, toast } from '../store/uiStore';
import { useProject } from '../store/projectStore';
import { stopPreview } from '../library/audition';
import AssetBrowser from './library/AssetBrowser';
import { TRANSITIONS } from '../engine/effects';
import { TEXT_PRESETS } from '../engine/text';
import LibraryManager from './LibraryManager';

const TABS: { id: string; label: string; icon: string }[] = [
  { id: 'user', label: 'Meine', icon: '📱' },
  { id: 'music', label: 'Musik', icon: '🎵' },
  { id: 'sfx', label: 'Sounds', icon: '💥' },
  { id: 'video', label: 'Videos', icon: '🎞️' },
  { id: 'image', label: 'Bilder', icon: '🖼️' },
  { id: 'overlay', label: 'Overlays', icon: '✨' },
  { id: 'text', label: 'Text', icon: 'T' },
  { id: 'transitions', label: 'Übergänge', icon: '⧉' },
  { id: 'voice', label: 'Aufnahmen', icon: '🎙️' },
];

export { stopPreview };

export default function LibraryPanel({ tabs = TABS.map((t) => t.id) }: { tabs?: string[] }) {
  const stored = useUI((s) => s.libraryTab);
  const setTab = useUI((s) => s.setLibraryTab);
  const tab = tabs.includes(stored) ? stored : tabs[0];
  const [manage, setManage] = useState(false);
  const shown = TABS.filter((t) => tabs.includes(t.id));
  return (
    <div className="flex flex-col h-full min-h-0">
      {shown.length > 1 && (
        <div className="flex gap-1.5 px-2 pb-2 shrink-0 overflow-x-auto scroll-thin">
          {shown.map((t) => (
            <button key={t.id} className={tab === t.id ? 'opt-on' : 'opt'} onClick={() => setTab(t.id)} data-testid={`tab-${t.id}`}>
              <span>{t.icon}</span>{t.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex-1 min-h-0">
        {tab === 'text' ? <TextTab /> : tab === 'transitions' ? <TransitionsTab /> : <AssetBrowser key={tab} category={tab as AssetCategory} onManage={() => setManage(true)} />}
      </div>
      {manage && <LibraryManager onClose={() => setManage(false)} />}
    </div>
  );
}

export function TextTab() {
  return (
    <div className="p-2 grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto h-full content-start">
      {TEXT_PRESETS.map((p) => (
        <button key={p.label} className="panel p-3 text-left hover:border-accent" onClick={() => addText(p.style)} data-testid="add-text">
          <div style={{ fontFamily: `"${p.style.font ?? (p.style.kind === 'title' ? 'Anton' : 'Montserrat')}"`, color: p.style.color ?? '#fff', fontSize: 18, textTransform: (p.style.uppercase ?? p.style.kind === 'title') ? 'uppercase' : 'none' }}>
            {p.label}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{p.style.kind === 'title' ? 'Titel' : 'Untertitel'}</div>
        </button>
      ))}
    </div>
  );
}

export function TransitionsTab() {
  const project = useProject((s) => s.project);
  const selectedId = useProject((s) => s.selectedId);
  const time = useProject((s) => s.time);
  const vids = (project?.data.clips ?? []).filter((c) => c.track === 'video');
  // Ziel: ausgewählter Video-Clip, sonst der Clip unter dem Abspielkopf
  const target = vids.find((c) => c.id === selectedId) ?? vids.find((c) => time >= c.start && time < c.start + c.duration);
  const idx = target ? vids.indexOf(target) : -1;
  const usable = target && idx > 0;
  return (
    <div className="p-2 flex flex-col gap-2 h-full overflow-y-auto">
      <p className="text-xs text-slate-400">
        {usable ? <>Übergang <b>vor</b> Clip {idx + 1} auf der Video-Spur:</> : 'Wähle auf der Video-Spur einen Clip ab dem 2. Clip aus. Der Übergang wird zwischen ihm und dem vorherigen Clip eingefügt.'}
      </p>
      <div className="grid grid-cols-3 gap-2">
        <button className={`panel p-2 text-xs ${usable && !target!.transitionIn ? '!border-accent' : ''}`} disabled={!usable} onClick={() => target && setTransition(target.id, undefined)}>
          <div className="text-xl">✕</div>Keiner
        </button>
        {TRANSITIONS.map((t) => (
          <button key={t.type} disabled={!usable} data-testid={`tr-${t.type}`}
            className={`panel p-2 text-xs disabled:opacity-40 ${target?.transitionIn?.type === t.type ? '!border-accent bg-accent/10' : ''}`}
            onClick={() => target && setTransition(target.id, { type: t.type, duration: target.transitionIn?.duration ?? 0.6 })}>
            <div className="text-xl">{t.icon}</div>{t.label}
          </button>
        ))}
      </div>
      <button className="btn mt-2" disabled={vids.length < 2} onClick={() => {
        const st = useProject.getState();
        st.commit((d) => { d.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start).slice(1).forEach((c, i) => { void i; c.transitionIn = { type: TRANSITIONS[Math.floor(Math.random() * TRANSITIONS.length)].type, duration: 0.6 }; }); });
        toast('Zufällige Übergänge auf alle Schnitte gesetzt', 'ok');
      }}>🎲 Allen Schnitten Übergänge geben</button>
    </div>
  );
}
