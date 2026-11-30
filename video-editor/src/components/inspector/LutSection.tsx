// Farb-Looks (3D-LUTs): eingebaute Looks + eigene .cube-Dateien
import { useRef, useState } from 'react';
import type { Clip } from '../../types';
import { updateClip } from '../../store/actions';
import { useLuts, importLut, removeLut } from '../../library/lut';
import { toast } from '../../store/uiStore';
import { Row, Slider, pct } from './controls';

export function LutSection({ c }: { c: Clip }) {
  const all = useLuts((s) => s.list);
  const ref = useRef<HTMLInputElement>(null);
  const [group, setGroup] = useState('Eingebaut');
  const [q, setQ] = useState('');
  const groupOf = (l: (typeof all)[number]) => (l.builtin ? 'Eingebaut' : l.group ?? 'Eigene');
  const groups = [...new Set(all.map(groupOf))];
  const words = q.trim().toLowerCase();
  const list = all.filter((l) => (words ? l.name.toLowerCase().includes(words) : groupOf(l) === group)).slice(0, 60);
  const current = all.find((l) => l.id === c.lut);
  return (
    <Row label="Looks (3D-LUT)">
      {groups.length > 1 && (
        <div className="flex flex-col gap-1.5 mb-1.5">
          <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
            {groups.map((g) => <button key={g} className={!words && group === g ? 'opt-on' : 'opt'} onClick={() => { setGroup(g); setQ(''); }} data-testid={`lutgroup-${g}`}>{g}</button>)}
          </div>
          <input className="field" placeholder={`${all.length} Looks durchsuchen …`} value={q} onChange={(e) => setQ(e.target.value)} data-testid="lut-search" />
          {current && <div className="text-xs text-slate-400">Aktiv: <b className="text-slate-200">{current.name}</b></div>}
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5" data-testid="luts">
        <button className={!c.lut ? 'opt-on' : 'opt'} onClick={() => updateClip(c.id, { lut: undefined })}>Kein Look</button>
        {list.map((l) => (
          <button key={l.id} className={`${c.lut === l.id ? 'opt-on' : 'opt'} !text-xs !whitespace-normal leading-tight`} onClick={() => updateClip(c.id, { lut: l.id })} data-testid={`lut-${l.id}`}
            onContextMenu={(e) => { if (!l.builtin) { e.preventDefault(); if (confirm(`LUT „${l.name}“ löschen?`)) removeLut(l.id); } }}>
            {l.builtin ? '' : '★ '}{l.name}
          </button>
        ))}
        <button className="opt !text-xs" onClick={() => ref.current?.click()} data-testid="lut-import">＋ .cube laden</button>
      </div>
      <input ref={ref} type="file" accept=".cube" hidden data-testid="lut-input" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        try { const l = await importLut(f); updateClip(c.id, { lut: l.id }); toast(`LUT „${l.name}“ geladen`, 'ok'); } catch (err: any) { toast('LUT: ' + err.message, 'error'); }
      }} />
      {c.lut && <Slider value={c.lutIntensity ?? 1} min={0} max={1} step={0.01} onChange={(v, l) => updateClip(c.id, { lutIntensity: v }, l)} fmt={pct} testid="lut-mix" />}
      <p className="text-[11px] text-slate-500 mt-1">Eigene LUTs (.cube aus Resolve, Premiere, LUT-Paketen) über „＋ .cube laden“. Eigene Looks (★) lange drücken zum Löschen.</p>
    </Row>
  );
}
