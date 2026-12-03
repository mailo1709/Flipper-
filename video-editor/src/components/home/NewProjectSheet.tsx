import { useState } from 'react';
import Modal from '../Modal';
import { createProject, useProject } from '../../store/projectStore';

export default function NewProjectSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(`Video ${new Date().toLocaleDateString('de-DE')} ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
  const go = async () => { const p = await createProject(name.trim() || 'Video', '9:16'); onClose(); useProject.getState().open(p); };
  return (
    <Modal title="＋ Neues Projekt" onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="new-project-sheet">
        <label className="label">Name</label>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} data-testid="np-name" />
        <p className="text-xs text-slate-400">Das Format (9:16, 16:9, 1:1 …) musst du nicht jetzt festlegen: Du kannst es im Editor oben jederzeit ändern. Start ist 9:16 für TikTok.</p>
        <button className="btn-primary !py-3" onClick={go} data-testid="np-create">Los geht's</button>
      </div>
    </Modal>
  );
}
