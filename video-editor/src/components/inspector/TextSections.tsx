import type { TextStyle } from '../../types';
import { updateText } from '../../store/actions';
import { useProject } from '../../store/projectStore';
import { useAllFonts } from '../../library/fonts';
import { TEXT_ANIMS, TEXT_LOOPS } from '../../engine/effects';
import { Row, Slider, Seg, pct } from './controls';

const mk = (id: string) => (p: Partial<TextStyle>, live = false) => updateText(id, p, live);

export function TextContentSection({ id, t }: { id: string; t: TextStyle }) {
  const set = mk(id);
  const fonts = useAllFonts();
  return (
    <>
      <Row label="Text">
        <textarea className="field min-h-[80px]" value={t.content} onFocus={() => useProject.getState().beginGesture()} onChange={(e) => set({ content: e.target.value }, true)} data-testid="text-content" />
      </Row>
      <Row label="Schrift">
        <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
          {fonts.map((f) => (
            <button key={f.family} className={t.font === f.family ? 'opt-on' : 'opt'} style={{ fontFamily: `"${f.family}"` }} onClick={() => set({ font: f.family })}>{f.label}</button>
          ))}
        </div>
      </Row>
    </>
  );
}

export function TextStyleSection({ id, t }: { id: string; t: TextStyle }) {
  const set = mk(id);
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <button className={t.bold ? 'opt-on' : 'opt'} onClick={() => set({ bold: !t.bold })}><b>B</b></button>
        <button className={t.italic ? 'opt-on' : 'opt'} onClick={() => set({ italic: !t.italic })}><i>I</i></button>
        <button className={t.uppercase ? 'opt-on' : 'opt'} onClick={() => set({ uppercase: !t.uppercase })}>AA</button>
        <button className={t.box ? 'opt-on' : 'opt'} onClick={() => set({ box: !t.box })}>▭ Box</button>
        {(['left', 'center', 'right'] as const).map((al) => <button key={al} className={t.align === al ? 'opt-on' : 'opt'} onClick={() => set({ align: al })}>{al === 'left' ? '⟸' : al === 'center' ? '≡' : '⟹'}</button>)}
      </div>
      <Row label="Größe"><Slider value={t.size} min={20} max={260} step={1} onChange={(v, l) => set({ size: v }, l)} /></Row>
      <div className="grid grid-cols-3 gap-2">
        <Row label="Farbe"><input type="color" value={t.color} onChange={(e) => set({ color: e.target.value })} className="w-full h-11 rounded bg-transparent" /></Row>
        <Row label="Kontur"><input type="color" value={t.outlineColor} onChange={(e) => set({ outlineColor: e.target.value })} className="w-full h-11 rounded bg-transparent" /></Row>
        <Row label="Box"><input type="color" value={t.boxColor.startsWith('#') ? t.boxColor.slice(0, 7) : '#000000'} onChange={(e) => set({ boxColor: e.target.value + 'cc' })} className="w-full h-11 rounded bg-transparent" /></Row>
      </div>
      {t.highlightColor !== undefined && (
        <Row label="Highlight-Farbe (Wort-für-Wort)"><input type="color" value={t.highlightColor} onChange={(e) => set({ highlightColor: e.target.value })} className="w-full h-11 rounded bg-transparent" /></Row>
      )}
      <Row label="Konturstärke"><Slider value={t.outlineWidth} min={0} max={20} step={0.5} onChange={(v, l) => set({ outlineWidth: v }, l)} /></Row>
      <Row label="Schatten"><Slider value={t.shadowBlur} min={0} max={60} step={1} onChange={(v, l) => set({ shadowBlur: v, shadowOffset: v > 0 ? Math.max(2, t.shadowOffset) : 0 }, l)} /></Row>
      <div className="grid grid-cols-2 gap-2">
        <Row label="Position X"><Slider value={t.x} min={0} max={1} step={0.005} onChange={(v, l) => set({ x: v }, l)} fmt={pct} /></Row>
        <Row label="Position Y"><Slider value={t.y} min={0} max={1} step={0.005} onChange={(v, l) => set({ y: v }, l)} fmt={pct} /></Row>
      </div>
    </>
  );
}

export function TextAnimSection({ id, t }: { id: string; t: TextStyle }) {
  const set = mk(id);
  return (
    <>
      <Row label="Einblenden"><Seg value={t.animIn} options={TEXT_ANIMS} onChange={(v) => set({ animIn: v })} testid="anim-in" /></Row>
      <Row label="Ausblenden"><Seg value={t.animOut} options={TEXT_ANIMS.filter((x) => x.id !== 'typewriter' && x.id !== 'words')} onChange={(v) => set({ animOut: v })} testid="anim-out" /></Row>
      <Row label="Dauer Ein/Aus"><Slider value={t.animDuration} min={0.1} max={2} step={0.05} onChange={(v, l) => set({ animDuration: v }, l)} fmt={(v) => v.toFixed(2) + 's'} /></Row>
      <Row label="Dauer-Animation (die ganze Zeit)"><Seg value={t.loop ?? 'none'} options={TEXT_LOOPS} onChange={(v) => set({ loop: v })} testid="loop" /></Row>
      {t.loop && t.loop !== 'none' && (
        <Row label={t.loop === 'marquee' ? 'Lauftext-Tempo' : 'Tempo'}><Slider value={t.loopSpeed ?? 1} min={0.2} max={4} step={0.05} onChange={(v, l) => set({ loopSpeed: v }, l)} fmt={(v) => v.toFixed(2) + '×'} testid="loop-speed" /></Row>
      )}
    </>
  );
}
