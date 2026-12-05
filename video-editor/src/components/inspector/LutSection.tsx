// Farb-Looks (3D-LUTs): eingebaute Looks + eigene .cube-Dateien
import { useRef, useState } from 'react';
import type { Clip } from '../../types';
import { updateClip } from '../../store/actions';
import { useLuts, importLut, removeLut, updateLut } from '../../library/lut';
import { toast } from '../../store/uiStore';
import { Row, Slider, pct } from './controls';

/** zuletzt gewählte LUT je Clip und Platz – für den A/B-Vergleich (nur in dieser Sitzung) */
const abPrev = new Map<string, string | undefined>();

export function LutSection({ c }: { c: Clip }) {
  const [slot, setSlot] = useState<1 | 2>(1);
  const [manage, setManage] = useState(false);
  const cur = slot === 1 ? c.lut : c.lut2;
  const key = `${c.id}:${slot}`;
  const pick = (id: string | undefined) => {
    if (id === cur) return;
    abPrev.set(key, cur);
    updateClip(c.id, slot === 1 ? { lut: id } : { lut2: id, ...(id ? {} : { lut2Intensity: undefined }) });
  };
  const prev = abPrev.get(key);
  const nameOf = (id?: string) => (id ? all.find((l) => l.id === id)?.name ?? id : 'Kein Look');
  const all = useLuts((s) => s.list);
  const ref = useRef<HTMLInputElement>(null);
  const [group, setGroup] = useState('Eingebaut');
  const [q, setQ] = useState('');
  const groupOf = (l: (typeof all)[number]) => (l.builtin ? 'Eingebaut' : l.group ?? 'Eigene');
  const groups = [...new Set(all.map(groupOf))];
  const words = q.trim().toLowerCase();
  const list = all.filter((l) => (words ? l.name.toLowerCase().includes(words) : groupOf(l) === group)).slice(0, 60);
  const current = all.find((l) => l.id === cur);
  return (
    <Row label="Looks (3D-LUT)">
      <div className="flex gap-1.5 flex-wrap items-center mb-1.5">
        <button className={`${slot === 1 ? 'opt-on' : 'opt'} !min-h-[32px] !text-xs`} onClick={() => setSlot(1)} data-testid="lut-slot-1">LUT 1{c.lut ? ' ●' : ''}</button>
        <button className={`${slot === 2 ? 'opt-on' : 'opt'} !min-h-[32px] !text-xs`} onClick={() => setSlot(2)} data-testid="lut-slot-2" title="Zweite LUT wird über die erste gelegt (z. B. Umrechnung + kreativer Look)">LUT 2 darüber{c.lut2 ? ' ●' : ''}</button>
        {prev !== undefined || abPrev.has(key) ? (
          <button className="opt !min-h-[32px] !text-xs" onClick={() => pick(prev)} data-testid="lut-ab" title="Zwischen der aktuellen und der vorher gewählten LUT wechseln">A/B ⇄ {nameOf(prev)}</button>
        ) : null}
        <button className={`${manage ? 'opt-on' : 'opt'} !min-h-[32px] !text-xs ml-auto`} onClick={() => setManage(!manage)} data-testid="lut-manage">⚙ Verwalten</button>
      </div>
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
        <button className={!cur ? 'opt-on' : 'opt'} onClick={() => pick(undefined)} data-testid="lut-none">Kein Look</button>
        {list.map((l) => (
          <div key={l.id} className="relative flex flex-col">
            <button className={`${cur === l.id ? 'opt-on' : 'opt'} !text-xs !whitespace-normal leading-tight flex-1`} onClick={() => pick(l.id)} data-testid={`lut-${l.id}`}
              onContextMenu={(e) => { if (!l.builtin) { e.preventDefault(); if (confirm(`LUT „${l.name}“ löschen?`)) removeLut(l.id); } }}>
              {l.builtin ? '' : '★ '}{l.name}
            </button>
            {manage && !l.builtin && (
              <div className="flex gap-1 justify-center mt-0.5">
                <button className="text-[11px] px-1.5 rounded bg-ink-700" aria-label="Umbenennen" data-testid="lut-rename" onClick={() => { const n = prompt('Neuer Name', l.name)?.trim(); if (n) updateLut(l.id, { name: n }); }}>✎</button>
                <button className="text-[11px] px-1.5 rounded bg-ink-700" aria-label="Kategorie" data-testid="lut-group" onClick={() => { const n = prompt('Kategorie (z. B. Kreuzfahrt, Hauttöne, Log-Umrechnung)', l.group ?? 'Eigene')?.trim(); if (n) { updateLut(l.id, { group: n }); setGroup(n); } }}>📁</button>
                <button className="text-[11px] px-1.5 rounded bg-ink-700" aria-label="Löschen" data-testid="lut-del" onClick={() => { if (confirm(`LUT „${l.name}“ löschen?`)) removeLut(l.id); }}>🗑</button>
              </div>
            )}
          </div>
        ))}
        <button className="opt !text-xs" onClick={() => ref.current?.click()} data-testid="lut-import">＋ .cube laden</button>
      </div>
      <input ref={ref} type="file" accept=".cube" hidden data-testid="lut-input" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        try { const l = await importLut(f); pick(l.id); toast(`LUT „${l.name}“ geladen`, 'ok'); } catch (err: any) { toast('LUT: ' + err.message, 'error'); }
      }} />
      {c.lut && <Slider value={c.lutIntensity ?? 1} min={0} max={1} step={0.01} onChange={(v, l) => updateClip(c.id, { lutIntensity: v }, l)} fmt={(v) => 'LUT 1: ' + pct(v)} testid="lut-mix" />}
      {c.lut2 && <Slider value={c.lut2Intensity ?? 1} min={0} max={1} step={0.01} onChange={(v, l) => updateClip(c.id, { lut2Intensity: v }, l)} fmt={(v) => 'LUT 2: ' + pct(v)} testid="lut2-mix" />}
      <p className="text-[11px] text-slate-500 mt-1">Eigene LUTs (.cube aus Resolve, Premiere, LUT-Paketen) über „＋ .cube laden“. „⚙ Verwalten“: eigene LUTs (★) umbenennen, in Kategorien sortieren, löschen. „A/B“ wechselt zur vorher gewählten LUT.</p>
    </Row>
  );
}
