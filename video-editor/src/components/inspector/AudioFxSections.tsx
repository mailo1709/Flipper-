// Phase 3: Equalizer, Bass/Höhen, Echo, Hall, Verzerrung, Stereo/Mono, Lautstärke-Verlauf
import type { AudioFx, Clip } from '../../types';
import { EQ_BANDS } from '../../types';
import { updateClip } from '../../store/actions';
import { useProject } from '../../store/projectStore';
import { FX_PRESETS, volumeKeyAt } from '../../engine/audioFx';
import { registerPanel } from '../panels/registry';
import { registerClipTools } from '../editor/clipTools';
import { Row, Slider, pct } from './controls';
import { getAsset } from '../../engine/assets';

const db = (v: number) => (v > 0 ? '+' : '') + v.toFixed(0) + ' dB';
const hz = (f: number) => (f >= 1000 ? f / 1000 + 'k' : String(f));

function AudioFxSection({ c }: { c: Clip }) {
  const fx = c.audioFx ?? {};
  const set = (p: Partial<AudioFx>, live = false) => updateClip(c.id, { audioFx: { ...fx, ...p } }, live);
  const eq = fx.eq ?? EQ_BANDS.map(() => 0);
  const echo = fx.echo ?? { mix: 0, time: 0.3, feedback: 0.4 };
  const rev = fx.reverb ?? { mix: 0, size: 0.5 };
  return (
    <>
      <Row label="Schnellwahl">
        <div className="flex flex-wrap gap-1.5">
          {FX_PRESETS.map((p) => <button key={p.id} className="opt" onClick={() => updateClip(c.id, { audioFx: JSON.parse(JSON.stringify(p.fx)) })} data-testid={`afx-${p.id}`}>{p.label}</button>)}
        </div>
      </Row>
      <Row label="Equalizer">
        <div className="flex gap-2 justify-between h-36 items-stretch" data-testid="eq">
          {EQ_BANDS.map((f, i) => (
            <div key={f} className="flex flex-col items-center gap-1 flex-1 min-w-0">
              <span className="text-[10px] text-slate-400">{db(eq[i])}</span>
              <input type="range" min={-12} max={12} step={1} value={eq[i]} className="flex-1 w-6 [writing-mode:vertical-lr] [direction:rtl]" aria-label={`${hz(f)} Hz`}
                onChange={(e) => { const n = [...eq]; n[i] = +e.target.value; set({ eq: n }, true); }} onPointerUp={() => set({ eq: [...eq] })} data-testid={`eq-${i}`} />
              <span className="text-[10px] text-slate-400">{hz(f)}</span>
            </div>
          ))}
        </div>
      </Row>
      <div className="grid grid-cols-2 gap-x-3">
        <Row label="Bass"><Slider value={fx.bass ?? 0} min={-12} max={12} step={1} onChange={(v, l) => set({ bass: v }, l)} fmt={db} testid="afx-bass" /></Row>
        <Row label="Höhen"><Slider value={fx.treble ?? 0} min={-12} max={12} step={1} onChange={(v, l) => set({ treble: v }, l)} fmt={db} testid="afx-treble" /></Row>
      </div>
      <Row label="Echo">
        <div className="grid grid-cols-3 gap-2">
          <Slider value={echo.mix} min={0} max={1} step={0.01} onChange={(v, l) => set({ echo: { ...echo, mix: v } }, l)} fmt={(v) => 'Stärke ' + pct(v)} testid="afx-echo" />
          <Slider value={echo.time} min={0.05} max={1.2} step={0.01} onChange={(v, l) => set({ echo: { ...echo, time: v } }, l)} fmt={(v) => v.toFixed(2) + ' s'} />
          <Slider value={echo.feedback} min={0} max={0.85} step={0.01} onChange={(v, l) => set({ echo: { ...echo, feedback: v } }, l)} fmt={(v) => 'Wdh. ' + pct(v)} />
        </div>
      </Row>
      <Row label="Hall">
        <div className="grid grid-cols-2 gap-2">
          <Slider value={rev.mix} min={0} max={1} step={0.01} onChange={(v, l) => set({ reverb: { ...rev, mix: v } }, l)} fmt={(v) => 'Stärke ' + pct(v)} testid="afx-reverb" />
          <Slider value={rev.size} min={0} max={1} step={0.01} onChange={(v, l) => set({ reverb: { ...rev, size: v } }, l)} fmt={(v) => 'Raum ' + pct(v)} />
        </div>
      </Row>
      <Row label="Verzerrung"><Slider value={fx.distortion ?? 0} min={0} max={1} step={0.01} onChange={(v, l) => set({ distortion: v }, l)} fmt={pct} testid="afx-dist" /></Row>
      <Row label="Stereo-Position">
        <Slider value={fx.pan ?? 0} min={-1} max={1} step={0.05} onChange={(v, l) => set({ pan: Math.abs(v) < 0.03 ? 0 : v }, l)} fmt={(v) => (v === 0 ? 'Mitte' : v < 0 ? `${Math.round(-v * 100)} % links` : `${Math.round(v * 100)} % rechts`)} testid="afx-pan" />
      </Row>
      <Row label="Kanäle">
        <div className="flex gap-1.5">
          <button className={!fx.mono ? 'opt-on' : 'opt'} onClick={() => set({ mono: false })}>Stereo</button>
          <button className={fx.mono ? 'opt-on' : 'opt'} onClick={() => set({ mono: true })} data-testid="afx-mono">Mono</button>
        </div>
      </Row>
      <button className="opt self-start" onClick={() => updateClip(c.id, { audioFx: undefined })}>Alles zurücksetzen</button>
      <p className="text-xs text-slate-400">Alles ist zerstörungsfrei: die Originaldatei bleibt unverändert, Vorschau und Export klingen gleich. „Rauschen entfernen“ findest du unter <b>Audio</b>.</p>
    </>
  );
}

/** Lautstärke-Verlauf: Punkte am Abspielkopf setzen, Werte ändern, löschen */
export function VolumeKeysSection({ c }: { c: Clip }) {
  const time = useProject((s) => s.time);
  const local = Math.max(0, Math.min(c.duration, time - c.start));
  const inside = time >= c.start && time <= c.start + c.duration;
  const keys = [...(c.volumeKeys ?? [])].sort((a, b) => a.t - b.t);
  const setKeys = (k: { t: number; v: number }[], live = false) => updateClip(c.id, { volumeKeys: k.length ? k : undefined }, live);
  return (
    <Row label="Lautstärke-Verlauf (Keyframes)">
      <div className="flex flex-col gap-2" data-testid="volkeys">
        <div className="flex gap-1.5 flex-wrap">
          <button className="opt" disabled={!inside} onClick={() => setKeys([...keys.filter((k) => Math.abs(k.t - local) > 0.05), { t: +local.toFixed(2), v: +volumeKeyAt(c, local).toFixed(2) }])} data-testid="volkey-add">◆ Punkt am Abspielkopf</button>
          {keys.length > 0 && <button className="opt" onClick={() => setKeys([])}>Alle löschen</button>}
        </div>
        {!inside && <p className="text-xs text-slate-400">Abspielkopf über den Clip stellen, um einen Punkt zu setzen.</p>}
        {keys.map((k, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-xs text-slate-400 w-12 shrink-0">{k.t.toFixed(1)} s</span>
            <div className="flex-1"><Slider value={k.v} min={0} max={2} step={0.01} onChange={(v, l) => setKeys(keys.map((x, j) => (j === i ? { ...x, v } : x)), l)} fmt={pct} testid={`volkey-${i}`} /></div>
            <button className="w-9 h-9 rounded-lg bg-ink-700" onClick={() => setKeys(keys.filter((_, j) => j !== i))} aria-label="Punkt löschen">✕</button>
          </div>
        ))}
      </div>
    </Row>
  );
}

registerPanel('clip-audiofx', 'Klang', (c) => <AudioFxSection c={c} />);
registerClipTools((c, kind) => {
  const audible = c.track === 'voice' || c.track === 'music' || c.track === 'sfx' || (kind === 'video' && !c.freeze);
  return audible && getAsset(c.assetId) ? [{ id: 'clip-audiofx', icon: '🎛', label: 'Klang' }] : [];
});
