// Tastenkürzel ansehen und frei belegen
import { useEffect, useState } from 'react';
import Modal from './Modal';
import { ACTIONS, RESERVED, comboOf, prettyCombo, loadBindings, saveBindings, keysOf, type KeyAction } from '../hooks/keymap';
import { toast } from '../store/uiStore';

export default function KeyboardModal({ onClose }: { onClose: () => void }) {
  const [b, setB] = useState(loadBindings());
  const [rec, setRec] = useState<KeyAction | null>(null);
  const [q, setQ] = useState('');
  const store = (next: Record<string, string[]>) => { setB(next); saveBindings(next); window.dispatchEvent(new Event('seacut-keys')); };

  useEffect(() => {
    if (!rec) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { setRec(null); return; }
      const c = comboOf(e);
      if (!c) return;
      if (RESERVED.includes(c)) { toast(`${prettyCombo(c)} ist von iPadOS belegt – bitte andere Tasten`, 'error'); return; }
      const next = { ...b };
      // Doppelbelegung vermeiden: bei anderen Aktionen entfernen
      for (const a of ACTIONS) if (a.id !== rec.id && keysOf(a, next).includes(c)) { next[a.id] = keysOf(a, next).filter((k) => k !== c); toast(`${prettyCombo(c)} war bei „${a.label}“ – dort entfernt`); }
      next[rec.id] = [...new Set([...keysOf(rec, next), c])];
      store(next);
      setRec(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rec, b]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = [...new Set(ACTIONS.map((a) => a.group))];
  const words = q.trim().toLowerCase();
  return (
    <Modal title="⌨️ Tastenkürzel" onClose={rec ? undefined : onClose} wide>
      <div className="flex flex-col gap-3" data-testid="keyboard-modal">
        <div className="flex gap-2">
          <input className="field flex-1" placeholder="Aktion suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="opt" onClick={() => { store({}); toast('Standard-Belegung wiederhergestellt', 'ok'); }} data-testid="keys-reset">⟲ Alle zurücksetzen</button>
        </div>
        {rec && <div className="panel p-3 text-sm !border-accent" data-testid="keys-recording">Drücke jetzt die neue Taste(n) für <b>„{rec.label}“</b> … (Esc = abbrechen)</div>}
        {groups.map((g) => {
          const list = ACTIONS.filter((a) => a.group === g && (!words || a.label.toLowerCase().includes(words)));
          if (!list.length) return null;
          return (
            <div key={g} className="flex flex-col gap-1">
              <div className="label">{g}</div>
              {list.map((a) => {
                const ks = keysOf(a, b);
                return (
                  <div key={a.id} className="flex items-center gap-2 py-1 border-b border-ink-800" data-testid={`key-${a.id}`}>
                    <span className="flex-1 text-sm">{a.label}</span>
                    {ks.map((k) => (
                      <button key={k} className="h-8 px-2 rounded-md bg-ink-700 text-xs font-mono" title="Antippen zum Entfernen" onClick={() => store({ ...b, [a.id]: ks.filter((x) => x !== k) })}>{prettyCombo(k)} ✕</button>
                    ))}
                    <button className="h-8 px-2 rounded-md bg-accent/20 text-accent text-xs" onClick={() => setRec(a)} data-testid={`key-add-${a.id}`}>＋ Taste</button>
                    {b[a.id] && <button className="h-8 px-2 rounded-md text-xs text-slate-400" onClick={() => { const n = { ...b }; delete n[a.id]; store(n); }}>⟲</button>}
                  </div>
                );
              })}
            </div>
          );
        })}
        <p className="text-[11px] text-slate-500">Einige Kombinationen (z. B. ⌘Tab, ⌘Leertaste, ⌘H) gehören iPadOS und lassen sich nicht belegen. Die Belegung gilt für dieses Gerät.</p>
      </div>
    </Modal>
  );
}
