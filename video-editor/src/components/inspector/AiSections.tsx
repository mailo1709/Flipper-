// Phase 6: lokale KI-Werkzeuge im Clip-Menü
import { useState } from 'react';
import type { Clip } from '../../types';
import { registerPanel } from '../panels/registry';
import { registerClipTools } from '../editor/clipTools';
import { Row, Slider, pct } from './controls';
import { getAsset } from '../../engine/assets';
import { removeSilence, splitScenes, beatSync, autoColorClip, trackMotion } from '../../store/aiActions';
import { updateClip } from '../../store/actions';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { haptic } from '../../ui/haptics';

function useRun() {
  const [busy, setBusy] = useState<{ p: number; label: string } | null>(null);
  const run = async (label: string, fn: (onP: (p: number, l: string) => void) => Promise<string>) => {
    setBusy({ p: 0, label });
    try { const msg = await fn((p, l) => setBusy({ p, label: l })); toast(msg, 'ok'); haptic('tap'); }
    catch (e: any) { toast(String(e?.message || e), 'error'); }
    finally { setBusy(null); }
  };
  const bar = busy && (
    <div className="flex flex-col gap-1" data-testid="ai-busy">
      <div className="text-xs text-slate-300">{busy.label}</div>
      <div className="h-2 rounded bg-ink-950 overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${Math.round(busy.p * 100)}%` }} /></div>
    </div>
  );
  return { busy: !!busy, run, bar };
}

function AiSection({ c }: { c: Clip }) {
  const a = getAsset(c.assetId);
  const kind = a?.kind;
  const [sil, setSil] = useState(0.4);
  const [sens, setSens] = useState(0.5);
  const { busy, run, bar } = useRun();
  const hasSound = c.track === 'voice' || c.track === 'music' || c.track === 'sfx' || (kind === 'video' && c.volume > 0);
  return (
    <>
      {bar}
      {hasSound && (
        <Row label="🔇 Stille entfernen (Pausen automatisch herausschneiden)">
          <Slider value={sil} min={0.2} max={1.5} step={0.05} onChange={(v) => setSil(v)} fmt={(v) => `Pausen ab ${v.toFixed(2)} s`} />
          <button className="opt-on mt-1" disabled={busy} data-testid="ai-silence"
            onClick={() => run('Stille wird gesucht …', async (onP) => { const r = await removeSilence(c, { minSilence: sil }, onP); return r > 0 ? `${r.toFixed(1)} s Stille entfernt` : 'Keine Pausen gefunden'; })}>Stille entfernen</button>
        </Row>
      )}
      {kind === 'video' && (
        <Row label="🎬 Szenen erkennen & teilen">
          <Slider value={sens} min={0} max={1} step={0.05} onChange={(v) => setSens(v)} fmt={(v) => 'Empfindlichkeit ' + pct(v)} />
          <button className="opt-on mt-1" disabled={busy} data-testid="ai-scenes"
            onClick={() => run('Szenen werden gesucht …', async (onP) => { const n = await splitScenes(c, sens, onP); return n ? `${n} Szenenwechsel – Clip geteilt` : 'Keine Szenenwechsel gefunden'; })}>Szenen teilen</button>
        </Row>
      )}
      {(kind === 'video' || kind === 'image') && (
        <Row label="✂️ Person freistellen (Hintergrund entfernen)">
          <p className="text-xs text-slate-400 mb-1">Erkennt Menschen und blendet alles andere aus. Ideal auf der Overlay-Spur über einem anderen Hintergrund. Funktioniert am besten bei Personen, die gut zu sehen sind.</p>
          <div className="flex gap-1.5">
            <button className={c.cutout ? 'opt-on' : 'opt'} onClick={() => updateClip(c.id, { cutout: true })} data-testid="ai-cutout-on">An</button>
            <button className={!c.cutout ? 'opt-on' : 'opt'} onClick={() => updateClip(c.id, { cutout: undefined })}>Aus</button>
          </div>
        </Row>
      )}
      {(kind === 'video' || kind === 'image') && (
        <Row label="🎨 Auto-Farbe (Helligkeit, Kontrast, Weißabgleich)">
          <div className="flex gap-1.5 flex-wrap">
            <button className="opt-on" disabled={busy} data-testid="ai-autocolor" onClick={() => run('Farben werden analysiert …', async () => { await autoColorClip(c); return 'Farben automatisch korrigiert'; })}>Diesen Clip</button>
            <button className="opt" disabled={busy} data-testid="ai-autocolor-all" onClick={() => run('Alle Clips werden analysiert …', async (onP) => {
              const vids = useProject.getState().project!.data.clips.filter((x) => (x.track === 'video' || x.track === 'overlay') && getAsset(x.assetId)?.kind !== 'audio');
              for (let i = 0; i < vids.length; i++) { onP(i / vids.length, `Clip ${i + 1} von ${vids.length} …`); await autoColorClip(vids[i]).catch(() => {}); }
              return `${vids.length} Clips korrigiert`;
            })}>Alle Clips</button>
            {c.adjust && <button className="opt" onClick={() => updateClip(c.id, { adjust: undefined })}>Zurücksetzen</button>}
          </div>
        </Row>
      )}
      {(c.track === 'overlay' || c.track === 'text') && (
        <Row label="🎯 Bewegung verfolgen">
          <p className="text-xs text-slate-400 mb-1">Lege den Sticker/Text zuerst auf das Objekt im Video (Abspielkopf an den Startpunkt). Dann folgt er ihm automatisch.</p>
          <button className="opt-on" disabled={busy} data-testid="ai-track" onClick={() => run('Bewegung wird verfolgt …', async (onP) => { const n = await trackMotion(c, onP); return `Verfolgt: ${n} Positionen (${(n / 10).toFixed(1)} s)`; })}>Verfolgen starten</button>
        </Row>
      )}
      {c.track === 'music' && (
        <Row label="🥁 Im Takt schneiden (Beat-Sync)">
          <p className="text-xs text-slate-400 mb-1">Alle Clips der Hauptspur werden so gekürzt, dass jeder Schnitt genau auf einen Beat dieser Musik fällt.</p>
          <div className="flex gap-1.5 flex-wrap">
            {[1, 2, 4].map((n) => (
              <button key={n} className={n === 1 ? 'opt-on' : 'opt'} disabled={busy} data-testid={`ai-beat-${n}`}
                onClick={() => run('Beats werden gesucht …', async (onP) => { const bpm = await beatSync(onP, n); return `Im Takt geschnitten (${bpm} BPM)`; })}>{n === 1 ? 'Jeder Beat' : `Alle ${n} Beats`}</button>
            ))}
          </div>
        </Row>
      )}
      <p className="text-[11px] text-slate-500">Alles läuft direkt auf deinem Gerät, ohne Internet. Rückgängig mit ↶.</p>
    </>
  );
}

/** Manuelle Farbkorrektur („Anpassen“) – auch Ergebnis von Auto-Farbe */
export function AdjustSection({ c }: { c: Clip }) {
  const a = c.adjust ?? { exposure: 0, contrast: 1, saturation: 1, temperature: 0 };
  const set = (p: Partial<typeof a>, live = false) => updateClip(c.id, { adjust: { ...a, ...p } }, live);
  const { busy, run, bar } = useRun();
  return (
    <Row label="Anpassen" right={<button className="opt !min-h-[32px] !text-xs" disabled={busy} onClick={() => run('Farben werden analysiert …', async () => { await autoColorClip(c); return 'Auto-Farbe angewendet'; })} data-testid="adjust-auto">✨ Auto</button>}>
      {bar}
      <div className="grid grid-cols-2 gap-x-3">
        <Slider value={a.exposure} min={-1} max={1} step={0.01} onChange={(v, l) => set({ exposure: v }, l)} fmt={(v) => 'Helligkeit ' + (v > 0 ? '+' : '') + v.toFixed(2)} testid="adj-exposure" />
        <Slider value={a.contrast} min={0.5} max={1.6} step={0.01} onChange={(v, l) => set({ contrast: v }, l)} fmt={(v) => 'Kontrast ' + pct(v)} />
        <Slider value={a.saturation} min={0} max={2} step={0.01} onChange={(v, l) => set({ saturation: v }, l)} fmt={(v) => 'Sättigung ' + pct(v)} />
        <Slider value={a.temperature} min={-0.4} max={0.4} step={0.01} onChange={(v, l) => set({ temperature: v }, l)} fmt={(v) => (v >= 0 ? 'Wärmer ' : 'Kälter ') + Math.round(Math.abs(v) * 250)} />
      </div>
    </Row>
  );
}

registerPanel('clip-ai', 'KI-Werkzeuge', (c) => <AiSection c={c} />);
registerClipTools((c, kind) => {
  const useful = kind === 'video' || kind === 'image' || c.track === 'voice' || c.track === 'music' || c.track === 'sfx' || c.track === 'overlay' || c.track === 'text';
  return useful ? [{ id: 'clip-ai', icon: '✨', label: 'KI' }] : [];
});
