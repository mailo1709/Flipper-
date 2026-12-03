// Baukasten: eigene Animation zusammenstellen, live ansehen, speichern und anwenden
import { useState } from 'react';
import { KEY_EASES } from '../../engine/motion';
import { buildAnimation, DEFAULT_BUILD, type AnimBuild } from '../../library/userLibCore';
import { saveAnimationData, applyAnimation } from '../../library/userLib';
import { Seg, Slider } from '../inspector/controls';
import { AnimPreview } from './AnimPreview';

const DIRS: { id: string; label: string; dx: number; dy: number }[] = [
  { id: 'none', label: '•', dx: 0, dy: 0 }, { id: 'l', label: '←', dx: -0.6, dy: 0 }, { id: 'r', label: '→', dx: 0.6, dy: 0 },
  { id: 'u', label: '↑', dx: 0, dy: -0.5 }, { id: 'd', label: '↓', dx: 0, dy: 0.5 },
];

export function AnimBuilder({ onDone }: { onDone: () => void }) {
  const [b, setB] = useState<AnimBuild>(DEFAULT_BUILD);
  const [name, setName] = useState('');
  const set = (p: Partial<AnimBuild>) => setB((o) => ({ ...o, ...p }));
  const anim = buildAnimation(b);
  const loop = b.kind === 'loop';
  const lbl = (s: string) => <div className="text-[11px] text-slate-400 mt-1">{s}</div>;
  return (
    <div className="rounded-xl bg-ink-900 p-2.5 flex flex-col gap-1.5" data-testid="anim-builder">
      <div className="flex items-center gap-3">
        <AnimPreview anim={anim} size={64} />
        <p className="text-[11px] text-slate-400 flex-1">So bewegt sich deine Animation. Stell unten ein, wie sie aussehen soll – die Vorschau links ändert sich sofort.</p>
      </div>
      {lbl('Wann?')}
      <Seg value={b.kind} onChange={(kind) => set({ kind, ...(kind === 'loop' ? { dy: 0, dx: 0, scale: 1.1, fade: false, ease: 'ease' } : { ease: 'expo' }) })}
        options={[{ id: 'in', label: 'Rein (Anfang)' }, { id: 'out', label: 'Raus (Ende)' }, { id: 'loop', label: 'Dauerhaft' }]} testid="ab-kind" />
      {lbl(loop ? 'Hin und her in Richtung' : b.kind === 'in' ? 'Kommt von' : 'Geht nach')}
      <div className="flex gap-1.5">
        {DIRS.map((d) => {
          const f = loop ? 0.08 : 1;
          const on = Math.abs(b.dx - d.dx * f) < 1e-3 && Math.abs(b.dy - d.dy * f) < 1e-3;
          return <button key={d.id} className={on ? 'opt-on flex-1 !min-h-[36px]' : 'opt flex-1 !min-h-[36px]'} onClick={() => set({ dx: d.dx * f, dy: d.dy * f })} data-testid={`ab-dir-${d.id}`}>{d.label}</button>;
        })}
      </div>
      {lbl('Größe dabei')}
      <Slider value={b.scale} min={0} max={3} step={0.05} onChange={(v) => set({ scale: v })} fmt={(v) => Math.round(v * 100) + '%'} testid="ab-scale" />
      {lbl('Drehung dabei')}
      <Slider value={b.rotate} min={-360} max={360} step={5} onChange={(v) => set({ rotate: v })} fmt={(v) => v + '°'} testid="ab-rotate" />
      {lbl(loop ? 'Länge eines Durchgangs: passt sich dem Clip an' : 'Dauer')}
      {loop
        ? <Slider value={b.repeats} min={1} max={12} step={1} onChange={(v) => set({ repeats: v })} fmt={(v) => `${v}× im Clip`} testid="ab-repeats" />
        : <Slider value={b.duration} min={0.1} max={3} step={0.05} onChange={(v) => set({ duration: v })} fmt={(v) => v.toFixed(2) + ' s'} testid="ab-duration" />}
      {lbl('Bewegungsgefühl')}
      <div className="grid grid-cols-3 gap-1.5">
        {KEY_EASES.filter((e) => e.id !== 'hold').map((e) => (
          <button key={e.id} className={b.ease === e.id ? 'opt-on !min-h-[34px] !text-xs' : 'opt !min-h-[34px] !text-xs'} onClick={() => set({ ease: e.id })} data-testid={`ab-ease-${e.id}`}>{e.label}</button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs mt-1"><input type="checkbox" checked={b.fade} onChange={(e) => set({ fade: e.target.checked })} data-testid="ab-fade" /> {loop ? 'Dabei etwas durchsichtig werden' : 'Dabei ein-/ausblenden'}</label>
      <input className="field mt-1" placeholder="Name, z. B. Mein Rein-Hüpfer" value={name} onChange={(e) => setName(e.target.value)} data-testid="ab-name" />
      <div className="grid grid-cols-2 gap-1.5">
        <button className="opt" onClick={() => applyAnimation(anim, undefined, 'Animation')} data-testid="ab-try">Am Clip ausprobieren</button>
        <button className="btn-primary" onClick={async () => { await saveAnimationData(anim, name || 'Meine Animation'); onDone(); }} data-testid="ab-save">Speichern</button>
      </div>
    </div>
  );
}
