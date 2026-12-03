// KI-Studio: alle automatischen Werkzeuge an einem Ort (läuft komplett offline)
import { useState } from 'react';
import Modal from '../Modal';
import DirectorTab from './DirectorTab';

type Tab = 'regie';
const TABS: [Tab, string][] = [['regie', '🎬 Auto-Schnitt']];

export default function KiStudioModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('regie');
  return (
    <Modal title="✨ KI-Studio (offline)" onClose={onClose} wide>
      <div className="flex flex-col gap-3" data-testid="ki-studio">
        {TABS.length > 1 && (
          <div className="flex flex-wrap gap-1.5">{TABS.map(([id, l]) => <button key={id} className={tab === id ? 'opt-on' : 'opt'} onClick={() => setTab(id)} data-testid={`ki-tab-${id}`}>{l}</button>)}</div>
        )}
        {tab === 'regie' && <DirectorTab onDone={onClose} />}
      </div>
    </Modal>
  );
}
