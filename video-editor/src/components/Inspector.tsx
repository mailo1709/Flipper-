import type { ReactNode } from 'react';
import { useProject } from '../store/projectStore';
import { updateClip, updateText, setTransition, maxDurationFor } from '../store/actions';
import { getAsset } from '../engine/assets';
import { FILTERS, KENBURNS, TRANSITIONS, TEXT_ANIMS } from '../engine/effects';
import { FONTS } from '../engine/text';
import type { Clip, TextStyle } from '../types';
import { fmtTime } from './format';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="label">{label}</div>
      {children}
    </div>
  );
}

/** Slider: live während des Ziehens, Undo-Eintrag einmal pro Geste */
function Slider({ value, min, max, step, onChange, fmt }: { value: number; min: number; max: number; step: number; onChange: (v: number, live: boolean) => void; fmt?: (v: number) => string }) {
  return (
    <div className="flex items-center gap-2">
      <input type="range" min={min} max={max} step={step} value={value}
        onPointerDown={() => useProject.getState().beginGesture()}
        onChange={(e) => onChange(+e.target.value, true)} />
      <span className="text-xs tabular-nums text-slate-300 w-12 text-right">{fmt ? fmt(value) : value}</span>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => <button key={o.id} className={value === o.id ? 'chip-on' : 'chip'} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}

export default function Inspector() {
  const project = useProject((s) => s.project);
  const selectedId = useProject((s) => s.selectedId);
  const c = project?.data.clips.find((x) => x.id === selectedId);
  if (!project) return null;
  if (!c) return <ProjectSettings />;
  const a = getAsset(c.assetId);
  const visual = c.track === 'video' || c.track === 'overlay';
  const hasAudio = c.track === 'voice' || c.track === 'music' || c.track === 'sfx' || a?.kind === 'video';
  const vids = project.data.clips.filter((x) => x.track === 'video');
  const isFirstVideo = c.track === 'video' && vids[0]?.id === c.id;
  const set = (p: Partial<Clip>, live = false) => updateClip(c.id, p, live);

  return (
    <div className="flex flex-col gap-4 p-3 overflow-y-auto h-full scroll-thin" data-testid="inspector">
      <div>
        <div className="text-sm font-bold truncate">{c.text ? 'Text' : a?.title ?? 'Clip'}</div>
        <div className="text-[11px] text-slate-500">Start {fmtTime(c.start, true)} · Länge {c.duration.toFixed(2)} s{a?.license ? ` · ${a.license}` : ''}</div>
      </div>

      {c.text && <TextControls id={c.id} t={c.text} />}

      <Row label="Länge (s)">
        <Slider value={+c.duration.toFixed(1)} min={0.2} max={Math.min(120, maxDurationFor(c))} step={0.1} onChange={(v, l) => set({ duration: v }, l)} fmt={(v) => v.toFixed(1)} />
      </Row>

      {(hasAudio || visual) && c.track !== 'text' && (
        <Row label="Geschwindigkeit">
          <div className="flex flex-wrap gap-1">
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
              <button key={s} className={c.speed === s ? 'chip-on' : 'chip'} onClick={() => {
                // Länge so anpassen, dass derselbe Quellausschnitt erhalten bleibt
                const srcLen = c.duration * c.speed;
                set({ speed: s, duration: a?.kind === 'image' ? c.duration : srcLen / s });
              }}>{s}×</button>
            ))}
          </div>
        </Row>
      )}

      {hasAudio && (
        <Row label="Lautstärke">
          <Slider value={c.volume} min={0} max={2} step={0.01} onChange={(v, l) => set({ volume: v }, l)} fmt={(v) => Math.round(v * 100) + '%'} />
        </Row>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Row label="Einblenden">
          <Slider value={c.fadeIn} min={0} max={Math.min(5, c.duration / 2)} step={0.05} onChange={(v, l) => set({ fadeIn: v }, l)} fmt={(v) => v.toFixed(1) + 's'} />
        </Row>
        <Row label="Ausblenden">
          <Slider value={c.fadeOut} min={0} max={Math.min(5, c.duration / 2)} step={0.05} onChange={(v, l) => set({ fadeOut: v }, l)} fmt={(v) => v.toFixed(1) + 's'} />
        </Row>
      </div>

      {visual && (
        <>
          {c.track === 'video' && !isFirstVideo && (
            <Row label="Übergang davor">
              <div className="grid grid-cols-3 gap-1">
                <button className={!c.transitionIn ? 'chip-on' : 'chip'} onClick={() => setTransition(c.id, undefined)}>Keiner</button>
                {TRANSITIONS.map((t) => (
                  <button key={t.type} className={c.transitionIn?.type === t.type ? 'chip-on' : 'chip'} onClick={() => setTransition(c.id, { type: t.type, duration: c.transitionIn?.duration ?? 0.6 })}>{t.icon} {t.label}</button>
                ))}
              </div>
              {c.transitionIn && (
                <Slider value={c.transitionIn.duration} min={0.2} max={2} step={0.05} onChange={(v, l) => set({ transitionIn: { ...c.transitionIn!, duration: v } }, l)} fmt={(v) => v.toFixed(2) + 's'} />
              )}
            </Row>
          )}
          <Row label="Farbfilter">
            <div className="grid grid-cols-4 gap-1.5">
              {FILTERS.map((f) => (
                <button key={f.id} onClick={() => set({ filter: f.id })} data-testid={`filter-${f.id}`}
                  className={`rounded-lg p-1 text-[10px] flex flex-col items-center gap-1 ${(c.filter ?? 'none') === f.id ? 'bg-accent text-ink-950 font-bold' : 'bg-ink-700'}`}>
                  <span className="w-7 h-7 rounded-full border-2 border-white/20" style={{ background: f.swatch }} />{f.label}
                </button>
              ))}
            </div>
            {c.filter && c.filter !== 'none' && (
              <Slider value={c.filterIntensity ?? 1} min={0} max={1} step={0.01} onChange={(v, l) => set({ filterIntensity: v }, l)} fmt={(v) => Math.round(v * 100) + '%'} />
            )}
          </Row>
          <Row label="Ken Burns (Zoom/Schwenk)">
            <Seg value={c.kenBurns ?? 'none'} options={KENBURNS} onChange={(v) => set({ kenBurns: v })} />
          </Row>
          <Row label="Wackeln (Shake)">
            <Slider value={c.shake ?? 0} min={0} max={1} step={0.01} onChange={(v, l) => set({ shake: v }, l)} fmt={(v) => Math.round(v * 100) + '%'} />
          </Row>
          <Row label="Bildausschnitt">
            <Seg value={c.fit ?? 'cover'} options={[{ id: 'cover', label: 'Füllen' }, { id: 'contain', label: 'Einpassen' }]} onChange={(v) => set({ fit: v })} />
          </Row>
          {c.track === 'overlay' && (
            <>
              <Row label="Deckkraft">
                <Slider value={c.opacity ?? 1} min={0} max={1} step={0.01} onChange={(v, l) => set({ opacity: v }, l)} fmt={(v) => Math.round(v * 100) + '%'} />
              </Row>
              <Row label="Mischmodus">
                <Seg value={c.blend ?? 'screen'} options={[{ id: 'normal', label: 'Normal' }, { id: 'screen', label: 'Negativ multipl.' }, { id: 'add', label: 'Addieren' }, { id: 'multiply', label: 'Multiplizieren' }]} onChange={(v) => set({ blend: v })} />
              </Row>
            </>
          )}
        </>
      )}
    </div>
  );
}

function TextControls({ id, t }: { id: string; t: TextStyle }) {
  const set = (p: Partial<TextStyle>, live = false) => updateText(id, p, live);
  return (
    <>
      <Row label="Text">
        <textarea className="field min-h-[70px]" value={t.content} onFocus={() => useProject.getState().beginGesture()} onChange={(e) => set({ content: e.target.value }, true)} data-testid="text-content" />
      </Row>
      <Row label="Schrift">
        <select className="field" value={t.font} onChange={(e) => set({ font: e.target.value })}>
          {FONTS.map((f) => <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>{f.label}</option>)}
        </select>
      </Row>
      <div className="flex flex-wrap gap-1">
        <button className={t.bold ? 'chip-on' : 'chip'} onClick={() => set({ bold: !t.bold })}><b>B</b></button>
        <button className={t.italic ? 'chip-on' : 'chip'} onClick={() => set({ italic: !t.italic })}><i>I</i></button>
        <button className={t.uppercase ? 'chip-on' : 'chip'} onClick={() => set({ uppercase: !t.uppercase })}>AA</button>
        <button className={t.box ? 'chip-on' : 'chip'} onClick={() => set({ box: !t.box })}>▭ Box</button>
        {(['left', 'center', 'right'] as const).map((al) => <button key={al} className={t.align === al ? 'chip-on' : 'chip'} onClick={() => set({ align: al })}>{al === 'left' ? '⟸' : al === 'center' ? '≡' : '⟹'}</button>)}
      </div>
      <Row label="Größe"><Slider value={t.size} min={20} max={260} step={1} onChange={(v, l) => set({ size: v }, l)} /></Row>
      <div className="grid grid-cols-3 gap-2">
        <Row label="Farbe"><input type="color" value={t.color} onChange={(e) => set({ color: e.target.value })} className="w-full h-9 rounded bg-transparent" /></Row>
        <Row label="Kontur"><input type="color" value={t.outlineColor} onChange={(e) => set({ outlineColor: e.target.value })} className="w-full h-9 rounded bg-transparent" /></Row>
        <Row label="Box"><input type="color" value={t.boxColor.startsWith('#') ? t.boxColor : '#000000'} onChange={(e) => set({ boxColor: e.target.value + 'cc' })} className="w-full h-9 rounded bg-transparent" /></Row>
      </div>
      <Row label="Konturstärke"><Slider value={t.outlineWidth} min={0} max={20} step={0.5} onChange={(v, l) => set({ outlineWidth: v }, l)} /></Row>
      <Row label="Schatten"><Slider value={t.shadowBlur} min={0} max={60} step={1} onChange={(v, l) => set({ shadowBlur: v, shadowOffset: v > 0 ? Math.max(2, t.shadowOffset) : 0 }, l)} /></Row>
      <div className="grid grid-cols-2 gap-2">
        <Row label="Position X"><Slider value={t.x} min={0} max={1} step={0.005} onChange={(v, l) => set({ x: v }, l)} fmt={(v) => Math.round(v * 100) + '%'} /></Row>
        <Row label="Position Y"><Slider value={t.y} min={0} max={1} step={0.005} onChange={(v, l) => set({ y: v }, l)} fmt={(v) => Math.round(v * 100) + '%'} /></Row>
      </div>
      <Row label="Einblend-Animation"><Seg value={t.animIn} options={TEXT_ANIMS} onChange={(v) => set({ animIn: v })} /></Row>
      <Row label="Ausblend-Animation"><Seg value={t.animOut} options={TEXT_ANIMS.filter((x) => x.id !== 'typewriter')} onChange={(v) => set({ animOut: v })} /></Row>
      <Row label="Animationsdauer"><Slider value={t.animDuration} min={0.1} max={2} step={0.05} onChange={(v, l) => set({ animDuration: v }, l)} fmt={(v) => v.toFixed(2) + 's'} /></Row>
    </>
  );
}

function ProjectSettings() {
  const project = useProject((s) => s.project)!;
  const d = project.data;
  const commit = useProject((s) => s.commit);
  const live = useProject((s) => s.live);
  return (
    <div className="flex flex-col gap-4 p-3 overflow-y-auto h-full">
      <div className="text-sm font-bold">Projekt-Einstellungen</div>
      <p className="text-xs text-slate-500">Tippe auf einen Clip in der Timeline, um ihn zu bearbeiten.</p>
      <Row label="Musik-Ducking (Musik leiser bei Voiceover)">
        <div className="flex items-center gap-2">
          <button className={d.ducking.enabled ? 'chip-on' : 'chip'} onClick={() => commit((x) => { x.ducking.enabled = !x.ducking.enabled; })} data-testid="ducking-toggle">{d.ducking.enabled ? 'An' : 'Aus'}</button>
        </div>
      </Row>
      {d.ducking.enabled && (
        <>
          <Row label="Musik während Voiceover">
            <Slider value={d.ducking.level} min={0} max={1} step={0.01} onChange={(v) => live((x) => { x.ducking.level = v; })} fmt={(v) => Math.round(v * 100) + '%'} />
          </Row>
          <div className="grid grid-cols-2 gap-2">
            <Row label="Absenken"><Slider value={d.ducking.attack} min={0.05} max={1.5} step={0.05} onChange={(v) => live((x) => { x.ducking.attack = v; })} fmt={(v) => v.toFixed(2) + 's'} /></Row>
            <Row label="Zurück"><Slider value={d.ducking.release} min={0.05} max={2} step={0.05} onChange={(v) => live((x) => { x.ducking.release = v; })} fmt={(v) => v.toFixed(2) + 's'} /></Row>
          </div>
        </>
      )}
      <Row label="Gesamtlautstärke">
        <Slider value={d.masterVolume} min={0} max={1.5} step={0.01} onChange={(v) => live((x) => { x.masterVolume = v; })} fmt={(v) => Math.round(v * 100) + '%'} />
      </Row>
      <Row label="Hintergrundfarbe">
        <input type="color" value={d.background} onChange={(e) => commit((x) => { x.background = e.target.value; })} className="w-full h-9 rounded bg-transparent" />
      </Row>
      <div className="text-xs text-slate-500">Format: {d.width}×{d.height} · {d.fps} fps (TikTok 9:16)</div>
    </div>
  );
}
