import { pasteAtPlayhead, exportFrame } from '../../store/editActions';
import { shareOrDownload } from '../../ui/share';
// Inhalt von Bottom-Sheet (Handy) bzw. Seitenleiste (Tablet)
import type { ReactNode } from 'react';
import type { PanelId } from '../../store/uiStore';
import { useUI, toast } from '../../store/uiStore';
import { useProject } from '../../store/projectStore';
import LibraryPanel, { TextTab, TransitionsTab } from '../LibraryPanel';
import ProjectSettings from '../inspector/ProjectSettings';
import { Section } from '../inspector/controls';
import * as CS from '../inspector/ClipSections';
import * as TS from '../inspector/TextSections';
import { getAsset } from '../../engine/assets';
import { splitAtPlayhead, addAdjustLayer } from '../../store/actions';
import { extraPanel, extraPanelTitle } from './registry';
import TemplatePicker from '../TemplatePicker';
import { ScopesPanel } from '../color/ColorPanel';
import Mixer from '../audio/Mixer';
import { MyLibrary } from '../mine/Mine';
import AllTools from '../editor/AllTools';
import { Icon } from '../../ui/icons';

export const PANEL_TITLES: Partial<Record<PanelId, string>> = {
  edit: 'Bearbeiten', audio: 'Audio', text: 'Text', effects: 'Effekte', transitions: 'Übergänge', library: 'Mediathek',
  'clip-basic': 'Länge', 'clip-speed': 'Tempo', 'clip-volume': 'Lautstärke', 'clip-filter': 'Filter', 'clip-motion': 'Bewegung',
  'clip-transition': 'Übergang', 'clip-text': 'Text', 'clip-textstyle': 'Stil', 'clip-anim': 'Animation', 'clip-overlay': 'Mischen',
  project: 'Projekt', templates: 'Vorlagen', scopes: 'Messung', mixer: 'Mischpult', 'my-library': 'Meine Sachen', 'clip-all': 'Alle Werkzeuge',
};
export const panelTitle = (p: PanelId) => PANEL_TITLES[p] ?? extraPanelTitle(p) ?? '';

function Tile({ icon, label, onClick, testid, tone }: { icon: string; label: string; onClick: () => void; testid?: string; tone?: 'cut' | 'danger' }) {
  return (
    <button className="flex flex-col items-center justify-center gap-1.5 min-h-[76px] rounded-2xl bg-ink-700 active:bg-ink-500 text-xs" onClick={onClick} data-testid={testid}>
      <span className={tone === 'cut' ? 'text-cut' : tone === 'danger' ? 'text-hot' : 'text-slate-200'}><Icon id={icon} size={26} /></span>{label}
    </button>
  );
}

function EditPanel() {
  const ui = useUI.getState();
  return (
    <div className="p-3 grid grid-cols-3 sm:grid-cols-4 gap-2 overflow-y-auto h-full content-start">
      <Tile icon="ki" label="KI-Studio" onClick={() => ui.setModal('ki')} testid="tile-ki" />
      <Tile icon="split" label="Teilen" onClick={splitAtPlayhead} tone="cut" />
      <Tile icon="record" label="Voiceover" onClick={() => ui.setModal('record')} />
      <Tile icon="prompter" label="Teleprompter" onClick={() => ui.setModal('prompter')} testid="tile-prompter" />
      <Tile icon="story" label="Story Factory" onClick={() => ui.setModal('story')} testid="tile-story" />
      <Tile icon="camera" label="iPhone-Kamera" onClick={() => ui.setModal('camera')} testid="tile-camera" />
      <Tile icon="project" label="Projekt" onClick={() => ui.setPanel('project')} testid="tile-project" />
      <Tile icon="media" label="Medien" onClick={() => ui.setPanel('library')} />
      <Tile icon="text" label="Text" onClick={() => ui.setPanel('text')} />
      <Tile icon="export" label="Exportieren" onClick={() => ui.setModal('export')} />
      <Tile icon="templates" label="Vorlage" onClick={() => ui.setPanel('templates')} testid="tile-templates" />
      <Tile icon="paste" label="Einfügen" onClick={pasteAtPlayhead} testid="tile-paste" />
      <Tile icon="adjustLayer" label="Effekt-Ebene" onClick={() => { if (addAdjustLayer()) ui.setPanel('clip-filter'); }} testid="tile-adjust" />
      <Tile icon="my-library" label="Meine Sachen" onClick={() => ui.setPanel('my-library')} testid="tile-mine" />
      <Tile icon="mixer" label="Mischpult" onClick={() => ui.setPanel('mixer')} testid="tile-mixer" />
      <Tile icon="draw" label="Zeichnen" onClick={() => ui.setModal('draw')} testid="tile-draw" />
      <Tile icon="multicam" label="Multicam" onClick={() => ui.setModal('multicam')} testid="tile-multicam" />
      <Tile icon="keys" label="Tastenkürzel" onClick={() => ui.setModal('keys')} testid="tile-keys" />
      <Tile icon="frame" label="Bild speichern" onClick={async () => { try { toast('Bild wird erstellt …'); await shareOrDownload(await exportFrame()); } catch (e: any) { toast(String(e?.message || e), 'error'); } }} testid="tile-frame" />
    </div>
  );
}

function AudioPanel() {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-2 pb-2 shrink-0 grid grid-cols-3 gap-2">
        <button className="opt" onClick={() => useUI.getState().setModal('record')} data-testid="record"><Icon id="record" size={18} /> Voiceover</button>
        <button className="opt" onClick={() => useUI.getState().setPanel('mixer')} data-testid="open-mixer"><Icon id="mixer" size={18} /> Mischpult</button>
        <button className="opt" onClick={() => useUI.getState().setModal('prompter')} data-testid="open-prompter"><Icon id="prompter" size={18} /> Prompter</button>
      </div>
      <div className="flex-1 min-h-0"><LibraryPanel tabs={['music', 'sfx', 'voice']} /></div>
    </div>
  );
}

/** Clip, auf den sich ein Werkzeug bezieht: Auswahl, sonst Video-Clip am Abspielkopf */
function useTargetClip() {
  const project = useProject((s) => s.project);
  const selectedId = useProject((s) => s.selectedId);
  const time = useProject((s) => s.time);
  const clips = project?.data.clips ?? [];
  return clips.find((c) => c.id === selectedId) ?? clips.find((c) => c.track === 'video' && time >= c.start && time < c.start + c.duration);
}

function ClipPanel({ panel }: { panel: PanelId }) {
  const c = useTargetClip();
  if (!c) return <p className="p-4 text-sm text-slate-400">Wähle zuerst einen Clip in der Timeline aus (antippen) oder stelle den Abspielkopf über ein Bild/Video.</p>;
  const extra = extraPanel(panel, c);
  if (extra) return <Section>{panel === 'clip-speed' && <CS.SpeedSection c={c} />}{extra}</Section>;
  const body: ReactNode = (() => {
    switch (panel) {
      case 'clip-basic': return <><CS.ClipHeader c={c} /><CS.DurationSection c={c} /><CS.FadeSection c={c} /></>;
      case 'clip-speed': return <CS.SpeedSection c={c} />;
      case 'clip-volume': return <CS.VolumeSection c={c} />;
      case 'clip-filter': return <CS.FilterSection c={c} />;
      case 'clip-motion': return <CS.MotionSection c={c} />;
      case 'clip-transition': return <CS.TransitionSection c={c} />;
      case 'clip-overlay': return <CS.OverlaySection c={c} />;
      case 'effects': return getAsset(c.assetId)?.kind === 'audio' ? <p className="text-sm text-slate-400">Effekte gibt es für Bilder und Videos.</p> : <><CS.FilterSection c={c} /><CS.MotionSection c={c} /></>;
      case 'clip-text': return c.text ? <TS.TextContentSection id={c.id} t={c.text} /> : null;
      case 'clip-textstyle': return c.text ? <TS.TextStyleSection id={c.id} t={c.text} /> : null;
      case 'clip-anim': return c.text ? <TS.TextAnimSection id={c.id} t={c.text} /> : null;
      default: return null;
    }
  })();
  return <Section>{body}</Section>;
}

export default function PanelContent({ panel }: { panel: PanelId }) {
  switch (panel) {
    case 'edit': return <EditPanel />;
    case 'audio': return <AudioPanel />;
    case 'text': return (
      <div className="flex flex-col h-full min-h-0">
        <div className="px-2 pb-1 shrink-0"><button className="opt w-full" onClick={() => useUI.getState().setModal('subtitles')} data-testid="auto-subs">🗣 Auto-Untertitel aus Voiceover</button></div>
        <div className="flex-1 min-h-0"><TextTab /></div>
      </div>
    );
    case 'effects': return (
      <div className="flex flex-col h-full min-h-0">
        <div className="px-2 pb-1 shrink-0"><button className="opt w-full" onClick={() => { if (addAdjustLayer()) useUI.getState().setPanel('clip-filter'); }} data-testid="add-adjust"><Icon id="adjustLayer" size={18} /> Effekt-Ebene hinzufügen <span className="text-[11px] text-slate-400 font-normal">(wirkt auf alles darunter)</span></button></div>
        <div className="flex-1 min-h-0"><ClipPanel panel="effects" /></div>
      </div>
    );
    case 'transitions': return <TransitionsTab />;
    case 'library': return <LibraryPanel tabs={['user', 'video', 'image', 'overlay']} />;
    case 'project': return <ProjectSettings />;
    case 'scopes': return <ScopesPanel />;
    case 'mixer': return <Mixer />;
    case 'my-library': return <MyLibrary />;
    case 'clip-all': return <AllTools />;
    case 'templates': return <div className="p-2 overflow-y-auto h-full"><TemplatePicker mode="insert" onDone={() => useUI.getState().setPanel(null)} /></div>;
    default: return <ClipPanel panel={panel} />;
  }
}
