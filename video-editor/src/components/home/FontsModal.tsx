import { useRef } from 'react';
import Modal from '../Modal';
import { TEXT_PRESETS } from '../../engine/text';
import { useAllFonts, importFont, removeFont, useFonts } from '../../library/fonts';
import { toast } from '../../store/uiStore';

export default function FontsModal({ onClose }: { onClose: () => void }) {
  const fonts = useAllFonts();
  const custom = useFonts((s) => s.custom);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Modal title="T Text & Schriftarten" onClose={onClose} wide>
      <div className="flex flex-col gap-4" data-testid="fonts-modal">
        <button className="opt-on self-start" onClick={() => ref.current?.click()} data-testid="font-import">＋ Eigene Schrift importieren (.ttf/.otf/.woff)</button>
        <input ref={ref} type="file" accept=".ttf,.otf,.woff,.woff2,font/*" hidden data-testid="font-input" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (!f) return;
          try { const r = await importFont(f); toast(`Schrift „${r.family}“ hinzugefügt`, 'ok'); } catch (err: any) { toast('Schrift: ' + err.message, 'error'); }
        }} />
        <div className="label">{fonts.length} Schriftarten</div>
        <div className="grid sm:grid-cols-2 gap-2">
          {fonts.map((f) => (
            <div key={f.family} className="panel px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0"><div className="text-xl truncate" style={{ fontFamily: `"${f.family}"` }}>Die Nacht auf See</div><div className="text-[11px] text-slate-500">{f.label}</div></div>
              {custom.some((c) => c.family === f.family) && <button className="opt shrink-0" onClick={() => removeFont(f.family)}>Entfernen</button>}
            </div>
          ))}
        </div>
        <div className="label">{TEXT_PRESETS.length} Text-Vorlagen</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {TEXT_PRESETS.map((p) => (
            <div key={p.label} className="panel p-3 text-center" style={{ fontFamily: `"${p.style.font ?? (p.style.kind === 'title' ? 'Anton' : 'Montserrat')}"`, color: p.style.color ?? '#fff' }}>{p.label}</div>
          ))}
        </div>
        <p className="text-xs text-slate-400">Im Editor: unten <b>Text</b> → Vorlage antippen. Eigene Schriften erscheinen danach in der Schriftauswahl.</p>
      </div>
    </Modal>
  );
}
