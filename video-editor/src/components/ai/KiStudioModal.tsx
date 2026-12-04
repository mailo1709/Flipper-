// KI-Studio: alle automatischen Werkzeuge an einem Ort (läuft komplett offline)
import { useState } from 'react';
import Modal from '../Modal';
import DirectorTab from './DirectorTab';
import CommandTab from './CommandTab';
import VoiceTab from './VoiceTab';
import AssistTab from './AssistTab';
import FinderTab from './FinderTab';
import MemoryTab from './MemoryTab';
import DoctorTab from './DoctorTab';
import { usePlan } from '../../store/planActions';

type Tab = 'assist' | 'regie' | 'voice' | 'befehl' | 'finder' | 'memory' | 'doctor';
const TABS: [Tab, string][] = [['assist', '🧭 Assistent'], ['regie', '🎬 Auto-Schnitt'], ['voice', '🎙 Voiceover & Skript'], ['befehl', '💬 Anweisungen'], ['finder', '🔎 Medien finden'], ['memory', '🧠 Mein Stil'], ['doctor', '🩺 Projekt-Check']];

export default function KiStudioModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('regie');
  // Während eine Vorschau läuft, Studio ausblenden (bleibt geöffnet, damit Eingaben erhalten bleiben)
  const staged = usePlan((s) => !!s.plan);
  return (
    <div style={{ display: staged ? 'none' : undefined }}>
    <Modal title="✨ KI-Studio (offline)" onClose={onClose} wide>
      <div className="flex flex-col gap-3" data-testid="ki-studio">
        {TABS.length > 1 && (
          <div className="flex flex-wrap gap-1.5">{TABS.map(([id, l]) => <button key={id} className={tab === id ? 'opt-on' : 'opt'} onClick={() => setTab(id)} data-testid={`ki-tab-${id}`}>{l}</button>)}</div>
        )}
        {tab === 'assist' && <AssistTab onAutopilot={() => setTab('regie')} onClose={onClose} />}
        {tab === 'regie' && <DirectorTab onDone={onClose} />}
        {tab === 'voice' && <VoiceTab onDone={onClose} />}
        {tab === 'befehl' && <CommandTab />}
        {tab === 'finder' && <FinderTab />}
        {tab === 'memory' && <MemoryTab onClose={onClose} />}
        {tab === 'doctor' && <DoctorTab onClose={onClose} />}
      </div>
    </Modal>
    </div>
  );
}
