// Großes Eingabefeld für Text-Clips: öffnet sich per Doppeltipp auf den Text (Timeline oder Vorschau).
// Alle Änderungen in einem Rückgängig-Schritt.
import { useEffect, useRef } from 'react';
import { useUI } from '../../store/uiStore';
import { useProject } from '../../store/projectStore';
import { updateText } from '../../store/actions';
import { useAllFonts } from '../../library/fonts';

const COLORS = ['#ffffff', '#000000', '#facc15', '#f43f5e', '#22d3ee', '#a3e635', '#c084fc', '#fb923c'];

export default function TextQuickEdit() {
  const id = useUI((s) => s.textEdit);
  const clip = useProject((s) => (id ? s.project?.data.clips.find((c) => c.id === id) : undefined));
  const fonts = useAllFonts();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!id) return;
    useProject.getState().beginGesture();
    const t = setTimeout(() => { const el = ref.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 50);
    return () => clearTimeout(t);
  }, [id]);
  if (!id || !clip?.text) return null;
  const t = clip.text;
  const close = () => { useProject.getState().undoIfUnchanged(); useUI.getState().setTextEdit(null); };
  const set = (p: Parameters<typeof updateText>[1]) => updateText(id, p, true);
  return (
    <div className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 pt-10" data-testid="text-quick"
      onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="w-full max-w-xl rounded-2xl bg-ink-900 ring-1 ring-ink-600 p-3 flex flex-col gap-3 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">✏️ Text bearbeiten</div>
          <button className="opt-on !min-h-[36px] px-4" onClick={close} data-testid="text-quick-done">Fertig</button>
        </div>
        <textarea ref={ref} value={t.content} rows={4} data-testid="text-quick-input"
          className="w-full rounded-xl bg-ink-950 ring-1 ring-ink-600 focus:ring-accent outline-none p-3 text-2xl leading-snug resize-none"
          style={{ fontFamily: `"${t.font}"`, color: t.color === '#000000' ? '#e5e7eb' : t.color, fontWeight: t.bold ? 700 : 400, fontStyle: t.italic ? 'italic' : 'normal', textTransform: t.uppercase ? 'uppercase' : 'none', textAlign: t.align }}
          placeholder="Hier deinen Text eingeben …"
          onChange={(e) => set({ content: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); close(); } }} />
        <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
          {fonts.slice(0, 14).map((f) => (
            <button key={f.family} className={t.font === f.family ? 'opt-on' : 'opt'} style={{ fontFamily: `"${f.family}"` }} onClick={() => set({ font: f.family })}>{f.label}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {COLORS.map((c) => (
            <button key={c} aria-label={`Farbe ${c}`} onClick={() => set({ color: c })}
              className={`w-8 h-8 rounded-full ring-2 ${t.color.toLowerCase() === c ? 'ring-white' : 'ring-ink-600'}`} style={{ background: c }} />
          ))}
          <span className="flex-1" />
          <button className={t.bold ? 'opt-on' : 'opt'} onClick={() => set({ bold: !t.bold })} aria-label="Fett"><b>B</b></button>
          <button className={t.box ? 'opt-on' : 'opt'} onClick={() => set({ box: !t.box })} aria-label="Hintergrund">▭</button>
          <button className={t.uppercase ? 'opt-on' : 'opt'} onClick={() => set({ uppercase: !t.uppercase })} aria-label="Großbuchstaben">AA</button>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          Größe
          <input type="range" min={24} max={220} value={t.size} className="flex-1" onChange={(e) => set({ size: +e.target.value })} data-testid="text-quick-size" />
        </div>
      </div>
    </div>
  );
}
