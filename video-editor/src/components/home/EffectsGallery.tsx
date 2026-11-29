// Galerie mit Live-Vorschau (WebGL) für Filter, Effekte und Übergänge
import { useEffect, useRef, useState } from 'react';
import Modal from '../Modal';
import { Renderer } from '../../engine/renderer';
import { FILTERS, EFFECTS, TRANSITIONS } from '../../engine/effects';
import { sampleA, sampleB } from './sample';
import { useLuts } from '../../library/lut';

type Kind = 'transitions' | 'effects' | 'filters' | 'looks';

export default function EffectsGallery({ onClose, initial = 'effects' }: { onClose: () => void; initial?: Kind }) {
  const [kind, setKind] = useState<Kind>(initial);
  const [sel, setSel] = useState<string>(initial === 'transitions' ? 'crossfade' : initial === 'filters' ? 'cinematic' : 'vhs');
  const canvas = useRef<HTMLCanvasElement>(null);
  const cur = useRef({ kind, sel });
  cur.current = { kind, sel };
  useEffect(() => {
    if (!canvas.current) return;
    const r = new Renderer(canvas.current, 270, 480, true);
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      const { kind, sel } = cur.current;
      if (kind === 'transitions') r.previewSample(sampleA(), { transition: sel, b: sampleB(), p: (Math.sin(t * 1.6) + 1) / 2, time: t });
      else if (kind === 'filters') r.previewSample(sampleA(), { filter: sel, time: t });
      else if (kind === 'looks') r.previewSample(sampleA(), { lut: sel, time: t });
      else r.previewSample(sampleA(), { effect: sel === 'none' ? undefined : sel, time: t });
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); r.destroy(); };
  }, []);
  const luts = useLuts((st) => st.list);
  const items = kind === 'looks' ? luts.map((l) => ({ id: l.id, label: l.name, icon: '🎨' }))
    : kind === 'transitions' ? TRANSITIONS.map((t) => ({ id: t.type, label: t.label, icon: t.icon }))
    : kind === 'filters' ? FILTERS.map((f) => ({ id: f.id, label: f.label, icon: '◐' }))
    : EFFECTS.map((e) => ({ id: e.id, label: e.label, icon: e.icon }));
  return (
    <Modal title="✦ Effekte, Filter & Übergänge" onClose={onClose} wide>
      <div className="flex flex-col gap-3" data-testid="effects-gallery">
        <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
          {([['effects', `Effekte (${EFFECTS.length - 1})`], ['transitions', `Übergänge (${TRANSITIONS.length})`], ['filters', `Filter (${FILTERS.length - 1})`], ['looks', `Looks (${luts.length})`]] as const).map(([k, l]) => (
            <button key={k} className={kind === k ? 'opt-on' : 'opt'} onClick={() => { setKind(k); setSel(k === 'transitions' ? 'crossfade' : k === 'filters' ? 'cinematic' : k === 'looks' ? 'teal-orange' : 'vhs'); }}>{l}</button>
          ))}
        </div>
        <div className="flex gap-3 items-start">
          <canvas ref={canvas} className="w-[135px] h-[240px] rounded-lg bg-black shrink-0" data-testid="gallery-canvas" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 flex-1 max-h-[55vh] overflow-y-auto scroll-thin">
            {items.map((it) => (
              <button key={it.id} className={sel === it.id ? 'opt-on !justify-start' : 'opt !justify-start'} onClick={() => setSel(it.id)}><span>{it.icon}</span>{it.label}</button>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-400">Anwenden im Editor: Clip antippen → <b>Effekte</b>, <b>Filter</b> (dort auch die Looks) oder <b>Übergang</b>. Stärke, Dauer und weitere Werte lassen sich dort einstellen.</p>
      </div>
    </Modal>
  );
}
