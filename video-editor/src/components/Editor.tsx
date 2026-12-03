// Editor im CapCut-Stil. Handy: Vorschau oben, Timeline, Werkzeugleiste unten, Bottom-Sheets.
// Tablet (breit): gleiches Layout, die Sheets erscheinen als Seitenleiste links.
import { useUI } from '../store/uiStore';
import MulticamModal from './MulticamModal';
import DrawModal from './DrawModal';
import CommandPalette from './CommandPalette';
import { useShortcuts } from '../hooks/useShortcuts';
import { useLayout } from '../ui/useLayout';
import Preview from './Preview';
import Timeline from './timeline/Timeline';
import ClipMenu from './timeline/ClipMenu';
import TopBar from './editor/TopBar';
import TransportBar from './editor/TransportBar';
import TimelineTools from './timeline/TimelineTools';
import BottomBar from './editor/BottomBar';
import Sheet from './Sheet';
import PanelContent, { panelTitle } from './panels/PanelContent';
import RecorderModal from './RecorderModal';
import ProEditor from './pro/ProEditor';
import KeyboardModal from './KeyboardModal';
import { usePro } from '../ui/proStore';
import ExportModal from './ExportModal';
import SubtitlesModal from './SubtitlesModal';
import KiStudioModal from './ai/KiStudioModal';
import PrompterModal from './prompter/PrompterModal';
import StoryFactory from './story/StoryFactory';
import './inspector/AdvancedSections'; // registriert Effekte/Keyframes/Chroma/Maske/Tempo
import './inspector/AudioSections'; // Ton trennen, Ausschnitt speichern, Stimm-Effekte
import './inspector/EditSections';
import './inspector/AudioFxSections';
import './inspector/FxStack';
import './inspector/AiSections'; // KI: Stille, Szenen, Beat-Sync, Auto-Farbe, Bewegung verfolgen // Klang: EQ, Bass/Höhen, Echo, Hall, Verzerrung, Stereo/Mono // Zuschneiden, Spiegeln, Standbild, Kopieren, Gruppen

export default function Editor() {
  useShortcuts();
  const layout = useLayout();
  const panel = useUI((s) => s.panel);
  const modal = useUI((s) => s.modal);
  const setModal = useUI((s) => s.setModal);
  const setPanel = useUI((s) => s.setPanel);
  const tablet = layout === 'tablet';
  const pro = usePro((s) => s.pro);

  if (tablet && pro) {
    return (
      <>
        <ProEditor />
        <ClipMenu />
        {modal === 'record' && <RecorderModal onClose={() => setModal(null)} />}
        {modal === 'export' && <ExportModal onClose={() => setModal(null)} />}
        {modal === 'subtitles' && <SubtitlesModal onClose={() => setModal(null)} />}
        {modal === 'keys' && <KeyboardModal onClose={() => setModal(null)} />}
        {modal === 'search' && <CommandPalette onClose={() => setModal(null)} />}
        {modal === 'draw' && <DrawModal onClose={() => setModal(null)} />}
        {modal === 'multicam' && <MulticamModal onClose={() => setModal(null)} />}
        {modal === 'ki' && <KiStudioModal onClose={() => setModal(null)} />}
        {modal === 'prompter' && <PrompterModal onClose={() => setModal(null)} />}
        {modal === 'story' && <StoryFactory onClose={() => setModal(null)} />}
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0 bg-ink-950" data-layout={layout}>
      {tablet && (
        <aside className="w-[380px] shrink-0 border-r border-ink-700 bg-ink-800 flex flex-col min-h-0" style={{ paddingTop: 'env(safe-area-inset-top)' }} data-testid="sidebar">
          <div className="h-11 px-3 flex items-center justify-between shrink-0">
            <span className="font-semibold text-sm">{panel ? panelTitle(panel) : 'Werkzeuge'}</span>
            {panel && <button className="w-11 h-11 text-accent text-xl" onClick={() => setPanel(null)} aria-label="Schließen">✓</button>}
          </div>
          <div className="flex-1 min-h-0">
            {panel ? <PanelContent panel={panel} /> : <p className="p-4 text-sm text-slate-400">Wähle unten ein Werkzeug oder tippe einen Clip in der Timeline an.</p>}
          </div>
        </aside>
      )}
      <div className="relative flex-1 min-w-0 flex flex-col min-h-0">
        <TopBar />
        <div className="flex flex-col min-h-0" style={{ flex: tablet ? '1.25 1 0' : '1 1 0' }}>
          <Preview />
        </div>
        <TransportBar />
        <TimelineTools />
        <div className="flex flex-col min-h-0" style={{ flex: '1 1 0', minHeight: 150 }}>
          <Timeline />
        </div>
        <BottomBar />
        {!tablet && panel && (
          <Sheet title={panelTitle(panel)} onClose={() => setPanel(null)}>
            <PanelContent panel={panel} />
          </Sheet>
        )}
      </div>
      <ClipMenu />
      {modal === 'record' && <RecorderModal onClose={() => setModal(null)} />}
      {modal === 'export' && <ExportModal onClose={() => setModal(null)} />}
      {modal === 'subtitles' && <SubtitlesModal onClose={() => setModal(null)} />}
      {modal === 'keys' && <KeyboardModal onClose={() => setModal(null)} />}
      {modal === 'search' && <CommandPalette onClose={() => setModal(null)} />}
      {modal === 'draw' && <DrawModal onClose={() => setModal(null)} />}
      {modal === 'multicam' && <MulticamModal onClose={() => setModal(null)} />}
        {modal === 'ki' && <KiStudioModal onClose={() => setModal(null)} />}
        {modal === 'prompter' && <PrompterModal onClose={() => setModal(null)} />}
        {modal === 'story' && <StoryFactory onClose={() => setModal(null)} />}
    </div>
  );
}
