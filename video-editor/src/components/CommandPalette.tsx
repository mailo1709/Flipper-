// Suchfenster „Wohin willst du?“: Begriff tippen → Werkzeug öffnet sich (⌘K oder Lupe oben)
import { useEffect, useRef, useState } from 'react';
import { useUI } from '../store/uiStore';
import { COMMANDS, searchCommands, type Command } from '../ui/commands';
import { Icon } from '../ui/icons';

const KEY = 'seacut.recentCommands';
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const rec = recent().map((id) => COMMANDS.find((c) => c.id === id)).filter(Boolean) as Command[];
  const list = q.trim() ? searchCommands(q) : [...rec, ...COMMANDS.filter((c) => !rec.includes(c))];
  const run = (c: Command) => {
    try { localStorage.setItem(KEY, JSON.stringify([c.id, ...recent().filter((x) => x !== c.id)].slice(0, 5))); } catch { /* privat */ }
    onClose();
    c.run();
  };
  return (
    <div className="fixed inset-0 z-[90] bg-black/60 flex items-start justify-center pt-[8vh] px-3" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-lg rounded-2xl bg-ink-800 border border-ink-600 shadow-2xl overflow-hidden flex flex-col max-h-[75dvh]" data-testid="palette" role="dialog" aria-label="Suchen">
        <div className="flex items-center gap-2 px-3 border-b border-ink-600">
          <Icon id="search" size={20} className="text-slate-400 shrink-0" />
          <input ref={input} className="flex-1 bg-transparent h-14 outline-none text-base" placeholder="Wohin willst du? z. B. Farbe, Mischpult, Zeitlupe …" value={q} data-testid="palette-input"
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(list.length - 1, s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === 'Enter' && list[sel]) { e.preventDefault(); run(list[sel]); }
              else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
            }} />
          <button className="text-sm text-slate-400 px-2 h-10" onClick={onClose}>Abbrechen</button>
        </div>
        <div className="overflow-y-auto scroll-thin py-1" data-testid="palette-list">
          {!q.trim() && rec.length > 0 && <div className="label px-4 pt-2 pb-1">Zuletzt</div>}
          {list.length === 0 && <div className="p-4 text-sm text-slate-400">Nichts gefunden. Versuch ein anderes Wort (z. B. „Ton“, „Text“, „Farbe“).</div>}
          {list.map((c, i) => (
            <button key={c.id} className={`w-full flex items-center gap-3 px-4 min-h-[48px] text-left ${i === sel ? 'bg-ink-600' : ''}`} onPointerMove={() => setSel(i)} onClick={() => run(c)} data-testid={`cmd-${c.id}`}>
              <Icon id={c.icon} size={20} className="text-slate-300 shrink-0" />
              <span className="flex-1 text-sm">{c.label}</span>
              {c.hint && <span className="text-[10px] text-slate-500">{c.hint}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export const openPalette = () => useUI.getState().setModal('search');
