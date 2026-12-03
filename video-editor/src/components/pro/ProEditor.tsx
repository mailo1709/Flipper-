// Profi-Modus (iPad quer): Medien links · Vorschau Mitte · Inspektor rechts · Timeline unten
import { useEffect } from 'react';
import { Icon } from '../../ui/icons';
import { usePro, WORKSPACES } from '../../ui/proStore';
import { useUI } from '../../store/uiStore';
import type { PanelId } from '../../store/uiStore';
import Preview from '../Preview';
import TopBar from '../editor/TopBar';
import TransportBar from '../editor/TransportBar';
import TimelineTools from '../timeline/TimelineTools';
import Timeline from '../timeline/Timeline';
import PanelContent from '../panels/PanelContent';
import Inspector from './Inspector';
import Splitter from './Splitter';

const LEFT_TABS: { id: PanelId; label: string; icon: string }[] = [
  { id: 'library', label: 'Medien', icon: 'library' }, { id: 'audio', label: 'Audio', icon: 'audio' }, { id: 'mixer', label: 'Mischpult', icon: 'mixer' },
  { id: 'text', label: 'Text', icon: 'text' }, { id: 'effects', label: 'Effekte', icon: 'effects' }, { id: 'scopes', label: 'Messung', icon: 'scopes' },
  { id: 'transitions', label: 'Übergänge', icon: 'transitions' }, { id: 'templates', label: 'Vorlagen', icon: 'templates' },
  { id: 'my-library', label: 'Meine', icon: 'my-library' }, { id: 'edit', label: 'Mehr', icon: 'edit' },
];

export default function ProEditor() {
  const p = usePro();
  const panel = useUI((s) => s.panel);
  // Knöpfe, die im Einfach-Modus ein Medien-Fenster öffnen, wechseln hier den linken Reiter
  useEffect(() => {
    if (panel && LEFT_TABS.some((t) => t.id === panel)) { p.setLeftTab(panel); useUI.getState().setPanel(null); }
  }, [panel]); // eslint-disable-line react-hooks/exhaustive-deps
  const W = window.innerWidth, H = window.innerHeight;
  return (
    <div className="flex flex-col h-full min-h-0 bg-ink-950" data-layout="pro">
      <TopBar />
      <div className="flex items-center gap-1 px-2 h-9 shrink-0 bg-ink-900 border-b border-ink-800" data-testid="workspaces">
        <span className="text-[11px] text-slate-500 mr-1">Arbeitsbereich</span>
        {WORKSPACES.map((w) => (
          <button key={w.id} className={`h-7 px-3 rounded-md text-xs ${p.workspace === w.id ? 'bg-accent text-ink-950 font-semibold' : 'bg-ink-800 text-slate-300'}`} onClick={() => p.setWorkspace(w.id)} data-testid={`ws-${w.id}`}>{w.label}</button>
        ))}
        <button className="h-7 px-3 rounded-md text-xs bg-ink-800 text-slate-200 ml-auto inline-flex items-center gap-1" onClick={() => useUI.getState().setModal('ki')} data-testid="pro-ki"><Icon id="ki" size={14} />KI-Studio</button>
        <button className="h-7 px-2 rounded-md text-xs text-slate-400" onClick={p.resetSizes} title="Bereichsgrößen zurücksetzen">⟲ Größen</button>
      </div>
      <div className="flex min-h-0" style={{ flex: '1 1 0' }}>
        <aside className="flex flex-col min-h-0 bg-ink-800" style={{ width: p.left }} data-testid="pro-left">
          <div className="flex gap-1 p-1.5 overflow-x-auto scroll-thin shrink-0 border-b border-ink-700">
            {LEFT_TABS.map((t) => (
              <button key={t.id} className={`h-8 px-2.5 rounded-lg text-xs whitespace-nowrap shrink-0 ${p.leftTab === t.id ? 'bg-accent text-ink-950 font-semibold' : 'bg-ink-700 text-slate-200'}`} onClick={() => p.setLeftTab(t.id)} data-testid={`left-${t.id}`}><span className="inline-flex items-center gap-1.5"><Icon id={t.icon} size={15} />{t.label}</span></button>
            ))}
          </div>
          <div className="flex-1 min-h-0"><PanelContent panel={p.leftTab} /></div>
        </aside>
        <Splitter dir="x" value={p.left} min={240} max={Math.max(260, W * 0.4)} onChange={(v) => p.setSize('left', v)} onReset={p.resetSizes} testid="split-left" />
        <main className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="flex-1 min-h-0 flex flex-col"><Preview /></div>
          <TransportBar />
        </main>
        <Splitter dir="x" value={p.right} min={260} max={Math.max(280, W * 0.4)} onChange={(v) => p.setSize('right', v)} onReset={p.resetSizes} invert testid="split-right" />
        <aside className="flex flex-col min-h-0 bg-ink-800" style={{ width: p.right }} data-testid="pro-right"><Inspector /></aside>
      </div>
      <Splitter dir="y" value={p.timeline} min={160} max={Math.max(200, H * 0.65)} onChange={(v) => p.setSize('timeline', v)} onReset={p.resetSizes} invert testid="split-timeline" />
      <div className="flex flex-col min-h-0 shrink-0" style={{ height: p.timeline }}>
        <TimelineTools />
        <div className="flex-1 min-h-0 flex flex-col"><Timeline /></div>
      </div>
    </div>
  );
}
