import type { ReactNode } from 'react';
export default function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`panel w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] flex flex-col shadow-2xl`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-ink-700">
          <h2 className="font-bold">{title}</h2>
          {onClose && <button className="icon-btn !w-8 !h-8" onClick={onClose} aria-label="Schließen">✕</button>}
        </div>
        <div className="p-4 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
