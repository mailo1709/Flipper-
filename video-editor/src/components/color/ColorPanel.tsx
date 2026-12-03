// Farbseite: Grundlagen · Farbräder · Kurven · HSL je Farbe · Farbe auswählen (+ Messanzeigen, Vorher/Nachher)
import { useState } from 'react';
import type { Clip, ColorGrade } from '../../types';
import { useColor, type ColorTab } from '../../color/colorStore';
import { setGrade, copyColor, pasteColor, colorToAll, resetColor } from '../../color/colorActions';
import { WHEELS, HSL_BANDS, DEFAULT_QUAL, rgbHsl } from '../../color/grade';
import { registerPanel } from '../panels/registry';
import { registerClipTools } from '../editor/clipTools';
import { usePro } from '../../ui/proStore';
import { useLayout } from '../../ui/useLayout';
import { Row, Slider, pct } from '../inspector/controls';
import { AdjustSection } from '../inspector/AiSections';
import { LutSection } from '../inspector/LutSection';
import ColorWheel from './ColorWheel';
import CurveEditor from './CurveEditor';
import Scopes from './Scopes';

const TABS: { id: ColorTab; label: string }[] = [
  { id: 'basis', label: 'Grundlagen' }, { id: 'raeder', label: 'Farbräder' }, { id: 'kurven', label: 'Kurven' },
  { id: 'hsl', label: 'Einzelne Farben' }, { id: 'auswahl', label: 'Auswahl' },
];
const signed = (v: number) => (v > 0 ? '+' : '') + Math.round(v * 100);

export default function ColorPanel({ c }: { c: Clip }) {
  const tab = useColor((s) => s.tab);
  const compare = useColor((s) => s.compare);
  const pro = usePro((s) => s.pro && s.workspace === 'farbe');
  const wide = useLayout() === 'tablet';
  const [scopes, setScopes] = useState(wide);
  const g = c.grade ?? {};
  const set = (p: Partial<ColorGrade>, live = false) => setGrade(c.id, p, live);
  return (
    <div className="flex flex-col gap-3" data-testid="color-panel">
      <div className="flex gap-1.5 flex-wrap">
        <button className={compare ? 'opt-on !min-h-[36px] !text-xs' : 'opt !min-h-[36px] !text-xs'} onClick={() => useColor.getState().set({ compare: !compare })} data-testid="color-compare">◧ Vorher/Nachher</button>
        {!pro && <button className={scopes ? 'opt-on !min-h-[36px] !text-xs' : 'opt !min-h-[36px] !text-xs'} onClick={() => setScopes(!scopes)} data-testid="color-scopes-toggle">📊 Messung</button>}
        <button className="opt !min-h-[36px] !text-xs" onClick={() => copyColor(c)} data-testid="color-copy">⎘ Kopieren</button>
        <button className="opt !min-h-[36px] !text-xs" onClick={() => pasteColor(c)} data-testid="color-paste">📋 Einfügen</button>
        <button className="opt !min-h-[36px] !text-xs" onClick={() => colorToAll(c)} data-testid="color-all">⇉ Auf alle</button>
        <button className="opt !min-h-[36px] !text-xs" onClick={() => resetColor(c)} data-testid="color-reset">⟲ Zurück</button>
      </div>
      {scopes && !pro && <Scopes />}
      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => <button key={t.id} className={`${tab === t.id ? 'opt-on' : 'opt'} !px-2.5 !text-[13px]`} onClick={() => useColor.getState().set({ tab: t.id })} data-testid={`ctab-${t.id}`}>{t.label}</button>)}
      </div>

      {tab === 'basis' && (
        <>
          <AdjustSection c={c} />
          <Row label="Feinschliff">
            <div className="grid grid-cols-2 gap-x-3">
              <Slider value={g.shadows ?? 0} min={-1} max={1} step={0.01} onChange={(v, l) => set({ shadows: v }, l)} fmt={(v) => 'Schatten ' + signed(v)} testid="grade-shadows" />
              <Slider value={g.highlights ?? 0} min={-1} max={1} step={0.01} onChange={(v, l) => set({ highlights: v }, l)} fmt={(v) => 'Lichter ' + signed(v)} testid="grade-highlights" />
              <Slider value={g.vibrance ?? 0} min={-1} max={1} step={0.01} onChange={(v, l) => set({ vibrance: v }, l)} fmt={(v) => 'Dynamik ' + signed(v)} testid="grade-vibrance" />
              <Slider value={g.tint ?? 0} min={-1} max={1} step={0.01} onChange={(v, l) => set({ tint: v }, l)} fmt={(v) => (v >= 0 ? 'Magenta ' : 'Grün ') + Math.round(Math.abs(v) * 100)} testid="grade-tint" />
            </div>
            <p className="text-[11px] text-slate-500">Dynamik macht blasse Farben kräftiger, ohne Hauttöne zu übertreiben.</p>
          </Row>
          <LutSection c={c} />
        </>
      )}

      {tab === 'raeder' && (
        <Row label="Farbräder" right={<button className="opt !min-h-[30px] !text-xs" onClick={() => set({ lift: undefined, gamma: undefined, gain: undefined, offset: undefined })} data-testid="wheels-reset">⟲ Alle</button>}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {WHEELS.map((w) => <ColorWheel key={w.id} id={w.id} label={w.label} hint={w.hint} value={g[w.id]} onChange={(v, l) => set({ [w.id]: v.x || v.y || v.l ? v : undefined } as Partial<ColorGrade>, l)} />)}
          </div>
          <p className="text-[11px] text-slate-500">Punkt in eine Farbe ziehen = diesen Bereich in die Richtung färben (z. B. Tiefen Richtung Blau, Lichter Richtung Orange). Doppelt tippen = Mitte.</p>
        </Row>
      )}

      {tab === 'kurven' && (
        <Row label="Kurven">
          <CurveEditor curves={g.curves} onChange={(ch, pts, l) => {
            const cur = { ...(g.curves ?? {}) };
            if (pts) cur[ch] = pts; else delete cur[ch];
            set({ curves: Object.keys(cur).length ? cur : undefined }, l);
          }} />
        </Row>
      )}

      {tab === 'hsl' && <HslTab c={c} />}
      {tab === 'auswahl' && <QualTab c={c} />}
    </div>
  );
}

function HslTab({ c }: { c: Clip }) {
  const [band, setBand] = useState(0);
  const g = c.grade ?? {};
  const v = g.hsl?.[band] ?? [0, 0, 0];
  const put = (k: number, x: number, live: boolean) => {
    const hsl = HSL_BANDS.map((_, i) => [...(g.hsl?.[i] ?? [0, 0, 0])]);
    hsl[band][k] = x;
    setGrade(c.id, { hsl: hsl.some((b) => b.some((y) => y)) ? hsl : undefined }, live);
  };
  return (
    <Row label="Einzelne Farben ändern" right={<button className="opt !min-h-[30px] !text-xs" onClick={() => setGrade(c.id, { hsl: undefined })} data-testid="hsl-reset">⟲ Alle</button>}>
      <div className="grid grid-cols-4 gap-1.5">
        {HSL_BANDS.map((b, i) => {
          const used = g.hsl?.[i]?.some((x) => x);
          return (
            <button key={b.id} onClick={() => setBand(i)} data-testid={`hsl-band-${b.id}`}
              className={`rounded-xl min-h-[44px] text-[11px] flex items-center justify-center gap-1.5 ${band === i ? 'bg-ink-500 ring-2 ring-accent font-semibold' : 'bg-ink-700'}`}>
              <span className="w-3.5 h-3.5 rounded-full" style={{ background: b.color }} />{b.label}{used ? ' •' : ''}
            </button>
          );
        })}
      </div>
      <Slider value={v[0]} min={-1} max={1} step={0.01} onChange={(x, l) => put(0, x, l)} fmt={(x) => 'Farbton ' + (x > 0 ? '+' : '') + Math.round(x * 30) + '°'} testid="hsl-hue" />
      <Slider value={v[1]} min={-1} max={1} step={0.01} onChange={(x, l) => put(1, x, l)} fmt={(x) => 'Sättigung ' + signed(x)} testid="hsl-sat" />
      <Slider value={v[2]} min={-1} max={1} step={0.01} onChange={(x, l) => put(2, x, l)} fmt={(x) => 'Helligkeit ' + signed(x)} testid="hsl-lum" />
      <p className="text-[11px] text-slate-500">Beispiel: Blau → Sättigung hoch macht das Meer kräftiger; Orange → Helligkeit hoch hellt Haut auf.</p>
    </Row>
  );
}

function QualTab({ c }: { c: Clip }) {
  const picking = useColor((s) => !!s.picking);
  const q = c.grade?.qual;
  const Q = q ?? { ...DEFAULT_QUAL, on: false };
  const setQ = (p: Partial<typeof Q>, live = false) => setGrade(c.id, { qual: { ...Q, ...p } }, live);
  const pick = () => {
    useColor.getState().set({
      pickRaw: true,
      picking: ([r, g, b]) => {
        const [h, s, l] = rgbHsl(r, g, b);
        const cur = useColor.getState();
        cur.set({ picking: null });
        setGrade(c.id, { qual: { ...Q, on: true, hue: Math.round(h), width: Math.max(Q.width, 30), sat: [Math.max(0, +(s - 0.3).toFixed(2)), Math.min(1, +(s + 0.4).toFixed(2))], lum: [Math.max(0, +(l - 0.3).toFixed(2)), Math.min(1, +(l + 0.3).toFixed(2))] } });
      },
    });
  };
  return (
    <>
      <Row label="Farbe auswählen (nur dort ändern)">
        <div className="flex gap-1.5 flex-wrap">
          <button className={Q.on ? 'opt-on' : 'opt'} onClick={() => setQ({ on: !Q.on })} data-testid="qual-on">{Q.on ? 'An' : 'Aus'}</button>
          <button className={picking ? 'opt-on' : 'opt'} onClick={() => (picking ? useColor.getState().set({ picking: null }) : pick())} data-testid="qual-pick">💧 {picking ? 'Tippe ins Bild …' : 'Pipette'}</button>
          <button className={Q.show ? 'opt-on' : 'opt'} disabled={!Q.on} onClick={() => setQ({ show: !Q.show })} data-testid="qual-show">◐ Auswahl zeigen</button>
          <button className={Q.invert ? 'opt-on' : 'opt'} disabled={!Q.on} onClick={() => setQ({ invert: !Q.invert })} data-testid="qual-invert">⇄ Umkehren</button>
        </div>
        <p className="text-[11px] text-slate-500">Mit der Pipette ins Vorschaubild tippen (z. B. auf das Meer). „Auswahl zeigen“ macht sichtbar, was erfasst ist: weiß = ausgewählt.</p>
      </Row>
      {Q.on && (
        <>
          <Row label="Welche Farbe">
            <div className="h-3 rounded-full" style={{ background: 'linear-gradient(90deg, hsl(0 85% 55%), hsl(60 85% 55%), hsl(120 85% 55%), hsl(180 85% 55%), hsl(240 85% 55%), hsl(300 85% 55%), hsl(360 85% 55%))' }} />
            <Slider value={Q.hue} min={0} max={360} step={1} onChange={(v, l) => setQ({ hue: v }, l)} fmt={(v) => `Farbton ${Math.round(v)}°`} testid="qual-hue" />
            <Slider value={Q.width} min={4} max={180} step={1} onChange={(v, l) => setQ({ width: v }, l)} fmt={(v) => `Breite ${Math.round(v)}°`} testid="qual-width" />
            <div className="grid grid-cols-2 gap-x-3">
              <Slider value={Q.sat[0]} min={0} max={1} step={0.01} onChange={(v, l) => setQ({ sat: [Math.min(v, Q.sat[1]), Q.sat[1]] }, l)} fmt={(v) => 'Sätt. ab ' + pct(v)} />
              <Slider value={Q.sat[1]} min={0} max={1} step={0.01} onChange={(v, l) => setQ({ sat: [Q.sat[0], Math.max(v, Q.sat[0])] }, l)} fmt={(v) => 'bis ' + pct(v)} />
              <Slider value={Q.lum[0]} min={0} max={1} step={0.01} onChange={(v, l) => setQ({ lum: [Math.min(v, Q.lum[1]), Q.lum[1]] }, l)} fmt={(v) => 'Hell. ab ' + pct(v)} />
              <Slider value={Q.lum[1]} min={0} max={1} step={0.01} onChange={(v, l) => setQ({ lum: [Q.lum[0], Math.max(v, Q.lum[0])] }, l)} fmt={(v) => 'bis ' + pct(v)} />
            </div>
            <Slider value={Q.soft} min={0} max={1} step={0.01} onChange={(v, l) => setQ({ soft: v }, l)} fmt={(v) => 'Weiche Kante ' + pct(v)} testid="qual-soft" />
          </Row>
          <Row label="Was in der Auswahl passiert">
            <Slider value={Q.dHue} min={-1} max={1} step={0.01} onChange={(v, l) => setQ({ dHue: v }, l)} fmt={(v) => 'Farbton ' + (v > 0 ? '+' : '') + Math.round(v * 60) + '°'} testid="qual-dhue" />
            <Slider value={Q.dSat} min={-1} max={1} step={0.01} onChange={(v, l) => setQ({ dSat: v }, l)} fmt={(v) => 'Sättigung ' + signed(v)} testid="qual-dsat" />
            <Slider value={Q.dLum} min={-1} max={1} step={0.01} onChange={(v, l) => setQ({ dLum: v }, l)} fmt={(v) => 'Helligkeit ' + signed(v)} testid="qual-dlum" />
            <button className="opt !min-h-[36px] !text-xs self-start" onClick={() => setGrade(c.id, { qual: undefined })} data-testid="qual-reset">⟲ Auswahl entfernen</button>
          </Row>
        </>
      )}
    </>
  );
}

registerPanel('clip-color', 'Farbe', (c) => <ColorPanel c={c} />);
registerClipTools((c, kind) => (c.track === 'adjust' || ((c.track === 'video' || c.track === 'overlay') && !c.text && (kind === 'video' || kind === 'image')) ? [{ id: 'clip-color', icon: '🎨', label: 'Farbe' }] : []));

/** Linker Bereich im Arbeitsbereich „Farbe“: große Messanzeigen */
export function ScopesPanel() {
  return (
    <div className="p-3 overflow-y-auto h-full scroll-thin flex flex-col gap-3" data-testid="scopes-panel">
      <Scopes big />
      <p className="text-[11px] text-slate-500">Die Anzeige folgt dem Vorschaubild. Wähle rechts einen Clip und stelle unter „Farbe“ ein.</p>
    </div>
  );
}
