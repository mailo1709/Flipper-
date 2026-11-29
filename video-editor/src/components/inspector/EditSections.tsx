// Phase 2: Zuschneiden, Spiegeln, Drehen, Standbild, Kopieren, Gruppen, Ebenen
import { getAsset } from '../../engine/assets';
import type { Clip } from '../../types';
import { updateClip } from '../../store/actions';
import { registerPanel } from '../panels/registry';
import { registerClipTools } from '../editor/clipTools';
import { Row, Slider, pct } from './controls';
import { copySelected, freezeFrame, toggleGroup, moveLayer, rotate90 } from '../../store/editActions';

const NO_CROP = { l: 0, t: 0, r: 0, b: 0 };
const CROP_PRESETS: { label: string; w: number; h: number }[] = [
  { label: '9:16', w: 9, h: 16 }, { label: '1:1', w: 1, h: 1 }, { label: '4:5', w: 4, h: 5 }, { label: '16:9', w: 16, h: 9 },
];

function CropSection({ c, srcW, srcH }: { c: Clip; srcW?: number; srcH?: number }) {
  const cr = c.crop ?? NO_CROP;
  const set = (p: Partial<typeof cr>, live = false) => {
    const n = { ...cr, ...p };
    // mindestens 5 % sichtbar lassen
    if (n.l + n.r > 0.95 || n.t + n.b > 0.95) return;
    updateClip(c.id, { crop: n }, live);
  };
  const preset = (w: number, h: number) => {
    if (!srcW || !srcH) return;
    const target = w / h, ra = srcW / srcH;
    if (ra > target) { const keep = target / ra; updateClip(c.id, { crop: { l: (1 - keep) / 2, r: (1 - keep) / 2, t: 0, b: 0 } }); }
    else { const keep = ra / target; updateClip(c.id, { crop: { t: (1 - keep) / 2, b: (1 - keep) / 2, l: 0, r: 0 } }); }
  };
  return (
    <>
      <Row label="Drehen & Spiegeln">
        <div className="flex flex-wrap gap-1.5">
          <button className="opt" onClick={() => rotate90(c)} data-testid="rotate90">↻ 90°</button>
          <button className={c.flipX ? 'opt-on' : 'opt'} onClick={() => updateClip(c.id, { flipX: !c.flipX })} data-testid="flip-x">⇋ Horizontal</button>
          <button className={c.flipY ? 'opt-on' : 'opt'} onClick={() => updateClip(c.id, { flipY: !c.flipY })} data-testid="flip-y">⇵ Vertikal</button>
        </div>
      </Row>
      <Row label="Zuschneiden – Schnellwahl">
        <div className="flex flex-wrap gap-1.5">
          <button className={!c.crop ? 'opt-on' : 'opt'} onClick={() => updateClip(c.id, { crop: undefined })}>Original</button>
          {CROP_PRESETS.map((p) => <button key={p.label} className="opt" disabled={!srcW} onClick={() => preset(p.w, p.h)} data-testid={`crop-${p.label}`}>{p.label}</button>)}
        </div>
      </Row>
      <div className="grid grid-cols-2 gap-x-3">
        <Row label="Links"><Slider value={cr.l} min={0} max={0.9} step={0.005} onChange={(v, l) => set({ l: v }, l)} fmt={pct} testid="crop-l" /></Row>
        <Row label="Rechts"><Slider value={cr.r} min={0} max={0.9} step={0.005} onChange={(v, l) => set({ r: v }, l)} fmt={pct} /></Row>
        <Row label="Oben"><Slider value={cr.t} min={0} max={0.9} step={0.005} onChange={(v, l) => set({ t: v }, l)} fmt={pct} /></Row>
        <Row label="Unten"><Slider value={cr.b} min={0} max={0.9} step={0.005} onChange={(v, l) => set({ b: v }, l)} fmt={pct} /></Row>
      </div>
      <p className="text-xs text-slate-400">Der zugeschnittene Teil füllt danach das Bild. Mit „Bewegung“ bzw. „Keyframes“ kannst du Größe und Position zusätzlich ändern.</p>
    </>
  );
}

registerPanel('clip-crop', 'Zuschneiden & Drehen', (c) => { const a = getAsset(c.assetId); return <CropSection c={c} srcW={a?.width} srcH={a?.height} />; });

registerClipTools((c, kind) => {
  const visual = (c.track === 'video' || c.track === 'overlay') && kind !== 'audio';
  const t: { id: string; icon: string; label: string; action?: (c: Clip) => void }[] = [];
  if (visual) t.push({ id: 'clip-crop', icon: '⛶', label: 'Zuschneiden' });
  if (visual && kind === 'video') t.push({ id: 'freeze', icon: '❄︎', label: 'Standbild', action: (x) => freezeFrame(x) });
  t.push({ id: 'copy', icon: '⎘', label: 'Kopieren', action: () => copySelected() });
  if (c.track !== 'video') t.push({ id: 'group', icon: '🔗', label: c.group ? 'Trennen' : 'Gruppieren', action: (x) => toggleGroup(x) });
  if (c.track === 'overlay' || c.track === 'text') {
    t.push({ id: 'layer-front', icon: '⬆︎', label: 'Nach vorne', action: (x) => moveLayer(x, 'front') }, { id: 'layer-back', icon: '⬇︎', label: 'Nach hinten', action: (x) => moveLayer(x, 'back') });
  }
  return t;
});
