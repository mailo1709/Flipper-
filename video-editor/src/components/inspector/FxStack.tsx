// „Aktive Effekte“: alles, was auf einem Clip liegt – einzeln ein-/ausschalten, einstellen oder entfernen
import type { Clip } from '../../types';
import { useProject } from '../../store/projectStore';
import { useUI, type PanelId } from '../../store/uiStore';
import { activeFx, removeFx, toggleFx } from '../../engine/activeFx';
import { getAsset } from '../../engine/assets';
import { registerPanel } from '../panels/registry';
import { clipTools, registerClipTools } from '../editor/clipTools';

function edit(id: string, fn: (c: Clip) => void) {
  useProject.getState().commit((d) => { const c = d.clips.find((x) => x.id === id); if (c) fn(c); });
}

export function FxStack({ c }: { c: Clip }) {
  const list = activeFx(c);
  const tools = new Set(clipTools(c, getAsset(c.assetId)?.kind).map((t) => t.id));
  const switchable = list.filter((x) => x.def.bypassable);
  const allOff = switchable.length > 0 && switchable.every((x) => !x.on);
  return (
    <div className="flex flex-col gap-2" data-testid="fx-stack">
      <p className="text-[11px] text-slate-400 leading-relaxed">Hier siehst du alles, was gerade auf diesem Clip liegt. Mit dem Schalter machst du einen Effekt <b>vorübergehend aus</b> – die Einstellung bleibt gespeichert. Mit 🗑 entfernst du ihn ganz.</p>
      {list.length === 0 && <div className="rounded-xl bg-ink-900 p-3 text-sm text-slate-400" data-testid="fx-empty">Auf diesem Clip liegen noch keine Effekte.</div>}
      {switchable.length > 1 && (
        <button className="opt !min-h-[38px] !text-xs self-start" data-testid="fx-all"
          onClick={() => edit(c.id, (x) => { const ids = switchable.map((s) => s.def.id); x.bypass = allOff ? undefined : ids; if (!x.bypass) delete x.bypass; })}>
          {allOff ? '● Alle wieder einschalten' : '○ Alle ausschalten (Vorher ansehen)'}
        </button>
      )}
      {list.map(({ def, on }) => (
        <div key={def.id} className={`rounded-xl bg-ink-900 px-2.5 py-2 flex items-center gap-2 ${on ? '' : 'opacity-60'}`} data-testid={`fx-row-${def.id}`} data-on={on ? '1' : '0'}>
          <span className="text-lg w-7 text-center shrink-0 emoji-mono">{def.icon}</span>
          <button className="flex-1 min-w-0 text-left" disabled={!def.tool || !tools.has(def.tool)} onClick={() => def.tool && useUI.getState().setPanel(def.tool as PanelId)} data-testid={`fx-open-${def.id}`}>
            <div className={`text-sm truncate ${on ? '' : 'line-through'}`}>{def.label}</div>
            {def.info && <div className="text-[11px] text-slate-400 truncate">{def.info(c)}</div>}
          </button>
          {def.bypassable ? (
            <button role="switch" aria-checked={on} aria-label={`${def.label} ${on ? 'ausschalten' : 'einschalten'}`}
              className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${on ? 'bg-accent' : 'bg-ink-600'}`}
              onClick={() => edit(c.id, (x) => toggleFx(x, def.id))} data-testid={`fx-toggle-${def.id}`}>
              <span className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          ) : <span className="text-[10px] text-slate-500 shrink-0 w-12 text-center">immer an</span>}
          <button className="w-9 h-9 rounded-lg bg-ink-700 text-sm shrink-0" aria-label={`${def.label} entfernen`} onClick={() => edit(c.id, (x) => removeFx(x, def.id))} data-testid={`fx-remove-${def.id}`}>🗑</button>
        </div>
      ))}
      <p className="text-[11px] text-slate-500">Tippe auf den Namen eines Effekts, um ihn einzustellen. Rückgängig wie immer mit ↶.</p>
    </div>
  );
}

registerPanel('clip-fx', 'Aktive Effekte', (c) => <FxStack c={c} />);
registerClipTools(() => [{ id: 'clip-fx', icon: 'fx', label: 'Effekte' }]);
