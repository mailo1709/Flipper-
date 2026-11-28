import type { ReactNode } from 'react';
/** Dialog: auf dem Handy vollflächig (mit Safe-Area), auf großen Bildschirmen zentriert */
export default function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid sm:place-items-center sm:p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`bg-ink-800 border border-ink-700 sm:rounded-xl w-full min-w-0 ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} h-full sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden`}
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex items-center justify-between px-4 py-2 border-b border-ink-700 shrink-0">
          <h2 className="font-bold truncate">{title}</h2>
          {onClose && <button className="w-11 h-11 grid place-items-center rounded-lg bg-ink-700 text-lg shrink-0" onClick={onClose} aria-label="Schließen">✕</button>}
        </div>
        <div className="p-4 overflow-y-auto min-w-0">{children}</div>
      </div>
    </div>
  );
}
