import { useProject } from '../../store/projectStore';
import ProxySection from './ProxySection';
import ColorField from '../color/ColorPicker';
import { Row, Slider, Section, pct } from './controls';
import { ASPECTS } from '../../types';

export default function ProjectSettings() {
  const project = useProject((s) => s.project)!;
  const d = project.data;
  const commit = useProject((s) => s.commit);
  const live = useProject((s) => s.live);
  return (
    <Section>
      <Row label="Musik-Ducking (Musik leiser bei Voiceover)">
        <div className="flex gap-1.5">
          <button className={d.ducking.enabled ? 'opt-on' : 'opt'} onClick={() => commit((x) => { x.ducking.enabled = true; })} data-testid="ducking-on">An</button>
          <button className={!d.ducking.enabled ? 'opt-on' : 'opt'} onClick={() => commit((x) => { x.ducking.enabled = false; })}>Aus</button>
        </div>
      </Row>
      {d.ducking.enabled && (
        <>
          <Row label="Musik während Voiceover"><Slider value={d.ducking.level} min={0} max={1} step={0.01} onChange={(v) => live((x) => { x.ducking.level = v; })} fmt={pct} /></Row>
          <div className="grid grid-cols-2 gap-2">
            <Row label="Absenken"><Slider value={d.ducking.attack} min={0.05} max={1.5} step={0.05} onChange={(v) => live((x) => { x.ducking.attack = v; })} fmt={(v) => v.toFixed(2) + 's'} /></Row>
            <Row label="Zurück"><Slider value={d.ducking.release} min={0.05} max={2} step={0.05} onChange={(v) => live((x) => { x.ducking.release = v; })} fmt={(v) => v.toFixed(2) + 's'} /></Row>
          </div>
        </>
      )}
      <Row label="Gesamtlautstärke"><Slider value={d.masterVolume} min={0} max={1.5} step={0.01} onChange={(v) => live((x) => { x.masterVolume = v; })} fmt={pct} /></Row>
      <Row label="Hintergrundfarbe"><ColorField label="Hintergrundfarbe" alpha={false} value={d.background} onChange={(v, l) => (l ? live : commit)((x) => { x.background = v; })} testid="color-background" /></Row>
      <Row label="Format (Seitenverhältnis)">
        <div className="flex flex-wrap gap-1.5">
          {ASPECTS.map((a) => (
            <button key={a.id} className={d.width === a.w && d.height === a.h ? 'opt-on' : 'opt'} title={a.hint} data-testid={`aspect-${a.id}`}
              onClick={() => commit((x) => { x.width = a.w; x.height = a.h; })}>{a.label}</button>
          ))}
        </div>
      </Row>
      <ProxySection />
      <Row label="Bildrate des Projekts">
        <div className="flex flex-wrap gap-1.5">
          {[24, 25, 30, 50, 60].map((f) => <button key={f} className={d.fps === f ? 'opt-on' : 'opt'} onClick={() => commit((x) => { x.fps = f; })}>{f}</button>)}
        </div>
      </Row>
      <div className="text-xs text-slate-500">{d.width}×{d.height} · {d.fps} fps</div>
    </Section>
  );
}
