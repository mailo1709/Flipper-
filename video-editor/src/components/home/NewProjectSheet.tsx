import { useState } from 'react';
import Modal from '../Modal';
import { ASPECTS } from '../../types';
import { createProject, useProject } from '../../store/projectStore';

export default function NewProjectSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(`Video ${new Date().toLocaleDateString('de-DE')} ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
  const [aspect, setAspect] = useState('9:16');
  const go = async () => { const p = await createProject(name.trim() || 'Video', aspect); onClose(); useProject.getState().open(p); };
  return (
    <Modal title="＋ Neues Projekt" onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="new-project-sheet">
        <label className="label">Name</label>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} data-testid="np-name" />
        <label className="label">Format</label>
        <div className="grid grid-cols-3 gap-2">
          {ASPECTS.map((a) => (
            <button key={a.id} className={`panel p-2 flex flex-col items-center gap-1 ${aspect === a.id ? '!border-accent bg-accent/10' : ''}`} onClick={() => setAspect(a.id)} data-testid={`np-aspect-${a.id}`}>
              <div className="border-2 border-current rounded-sm" style={{ width: a.w > a.h ? 40 : (40 * a.w) / a.h, height: a.h > a.w ? 40 : (40 * a.h) / a.w }} />
              <b className="text-sm">{a.label}</b><span className="text-[10px] text-slate-400 text-center leading-tight">{a.hint}</span>
            </button>
          ))}
        </div>
        <button className="btn-primary !py-3" onClick={go} data-testid="np-create">Los geht's</button>
      </div>
    </Modal>
  );
}
