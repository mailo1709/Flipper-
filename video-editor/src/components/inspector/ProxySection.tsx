// Projekt-Einstellungen: Proxys (Arbeitskopien) für flüssige Vorschau großer Videos
import { useState } from 'react';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { getAsset } from '../../engine/assets';
import { requestStill } from '../../engine/player';
import { useProxy, makeProxies, deleteProxies, cancelProxies, proxyEnabled, setProxyEnabled, needsProxy } from '../../library/proxy';
import { Row } from './controls';

export default function ProxySection() {
  const clips = useProject((s) => s.project?.data.clips ?? []);
  const p = useProxy();
  const [on, setOn] = useState(proxyEnabled());
  const ids = [...new Set(clips.map((c) => c.assetId).filter((id) => getAsset(id)?.kind === 'video'))] as string[];
  const withProxy = ids.filter((id) => getAsset(id)?.proxyPath).length;
  const big = ids.filter((id) => needsProxy(getAsset(id)!)).length;
  return (
    <Row label="Proxys (flüssige Vorschau)">
      <p className="text-[11px] text-slate-400">Kleine Arbeitskopien (540p) großer Videos – die Vorschau ruckelt nicht mehr, der Export nutzt trotzdem immer die Originale in voller Qualität.</p>
      <div className="text-xs text-slate-300" data-testid="proxy-status">{ids.length} Videos im Projekt · {withProxy} mit Proxy{big ? ` · ${big} groß (über 720p) ohne Proxy` : ''}</div>
      {p.running ? (
        <div className="flex flex-col gap-1.5" data-testid="proxy-progress">
          <div className="text-xs">Erstelle {p.done + 1}/{p.total}: {p.current}</div>
          <div className="h-1.5 rounded bg-ink-600 overflow-hidden"><div className="h-full bg-accent" style={{ width: `${Math.round(p.progress * 100)}%` }} /></div>
          <button className="opt !min-h-[36px] !text-xs self-start" onClick={cancelProxies}>Abbrechen</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          <button className="opt !text-xs" disabled={withProxy === ids.length || !ids.length} data-testid="proxy-make"
            onClick={async () => { const n = await makeProxies(ids); toast(`${n} Proxy${n === 1 ? '' : 's'} erstellt`, 'ok'); requestStill(); }}>Proxys erstellen</button>
          {withProxy > 0 && <button className="opt !text-xs" onClick={async () => { await deleteProxies(ids); toast('Proxys gelöscht'); requestStill(); }} data-testid="proxy-delete">Löschen</button>}
          <button className={on ? 'opt-on !text-xs' : 'opt !text-xs'} data-testid="proxy-toggle" onClick={() => { setProxyEnabled(!on); setOn(!on); requestStill(); }}>{on ? 'Vorschau nutzt Proxys' : 'Vorschau: Originale'}</button>
        </div>
      )}
    </Row>
  );
}
