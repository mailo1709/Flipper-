// Audio-Werkzeuge am Clip: Ton vom Video trennen, Ausschnitt speichern, Stimm-Effekte
import { useState } from 'react';
import type { Clip } from '../../types';
import { getAsset, putAsset } from '../../engine/assets';
import { useProject } from '../../store/projectStore';
import { baseClip } from '../../store/actions';
import { toast } from '../../store/uiStore';
import { extractAudio, processVoice, VOICE_FX } from '../../library/audioTools';
import { registerPanel } from '../panels/registry';
import { registerClipTools } from '../editor/clipTools';
import { Row } from './controls';

function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try { await fn(); } catch (e: any) { toast(e.message || String(e), 'error'); }
    setBusy(null);
  };
  return { busy, run };
}

function AudioToolsSection({ c }: { c: Clip }) {
  const a = getAsset(c.assetId);
  const { busy, run } = useBusy();
  if (!a) return null;
  const from = c.inPoint, to = c.inPoint + c.duration * c.speed;
  const isVideo = a.kind === 'video';
  return (
    <>
      {isVideo && (
        <Row label="Ton vom Video">
          <button className="opt w-full" disabled={!!busy} data-testid="detach-audio" onClick={() => run('Ton wird getrennt …', async () => {
            const na = await extractAudio(a, { from, to, title: `${a.title} (Ton)`, category: 'user', sub: 'ton' });
            putAsset(na);
            useProject.getState().commit((d) => {
              const v = d.clips.find((x) => x.id === c.id);
              if (v) v.volume = 0;
              d.clips.push(baseClip('sfx', c.start, c.duration, { assetId: na.id, volume: c.volume || 1, speed: c.speed }));
            });
            toast('Ton als eigener Clip auf der Sound-Spur', 'ok');
          })}>🔊 Ton trennen (eigene Spur)</button>
        </Row>
      )}
      <Row label="In der Mediathek speichern">
        <div className="grid grid-cols-2 gap-1.5">
          <button className="opt" disabled={!!busy} data-testid="save-as-sound" onClick={() => run('Speichere …', async () => {
            await extractAudio(a, { from, to, title: `${a.title} – Ausschnitt`, category: 'sfx', sub: 'eigene' });
            toast('Als Sound gespeichert (Sounds → eigene)', 'ok');
          })}>💥 als Sound</button>
          <button className="opt" disabled={!!busy} onClick={() => run('Speichere …', async () => {
            await extractAudio(a, { from, to, title: `${a.title} – Ausschnitt`, category: 'music', sub: 'eigene' });
            toast('Als Song gespeichert (Musik → eigene)', 'ok');
          })}>🎵 als Song</button>
        </div>
        <p className="text-[11px] text-slate-500">Gespeichert wird der Bereich, den der Clip gerade zeigt ({(to - from).toFixed(1)} s). Vorher an den Griffen zuschneiden.</p>
      </Row>
      {busy && <div className="text-sm text-accent">{busy}</div>}
    </>
  );
}

function VoiceSection({ c }: { c: Clip }) {
  const a = getAsset(c.assetId);
  const [denoise, setDenoise] = useState(true);
  const [norm, setNorm] = useState(true);
  const [fx, setFx] = useState(c.voiceFx ?? 'clean');
  const { busy, run } = useBusy();
  if (!a || a.kind !== 'audio') return <p className="text-sm text-slate-400">Für Audio-Clips (Voiceover).</p>;
  return (
    <>
      <Row label="Stimm-Effekt">
        <div className="grid grid-cols-3 gap-1.5">
          {VOICE_FX.map((f) => <button key={f.id} className={fx === f.id ? 'opt-on' : 'opt'} onClick={() => setFx(f.id)} data-testid={`vfx-${f.id}`}>{f.icon} {f.label}</button>)}
        </div>
      </Row>
      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-3 min-h-[44px] text-sm"><input type="checkbox" className="w-5 h-5" checked={denoise} onChange={(e) => setDenoise(e.target.checked)} /> Rauschen entfernen (Brummen, Zischen, Pausen)</label>
        <label className="flex items-center gap-3 min-h-[44px] text-sm"><input type="checkbox" className="w-5 h-5" checked={norm} onChange={(e) => setNorm(e.target.checked)} /> Lautheit angleichen (≈ −16 LUFS)</label>
      </div>
      <button className="opt-on w-full" disabled={!!busy} data-testid="vfx-apply" onClick={() => run('Stimme wird bearbeitet …', async () => {
        const na = await processVoice(a, { denoise, normalize: norm, fx });
        putAsset(na);
        useProject.getState().commit((d) => { const x = d.clips.find((k) => k.id === c.id); if (x) { x.assetId = na.id; x.voiceFx = fx; } });
        toast('Stimme bearbeitet – Rückgängig stellt das Original her', 'ok');
      })}>Anwenden</button>
      {busy && <div className="text-sm text-accent">{busy}</div>}
    </>
  );
}

registerPanel('clip-audio', 'Audio-Werkzeuge', (c) => <AudioToolsSection c={c} />);
registerPanel('clip-voice', 'Stimme', (c) => <VoiceSection c={c} />);
registerClipTools((c, kind) => {
  const t = [];
  if (kind === 'audio' || kind === 'video') t.push({ id: 'clip-audio', icon: '🎚', label: 'Audio' });
  if (kind === 'audio' && (c.track === 'voice' || c.track === 'sfx' || c.track === 'music')) t.push({ id: 'clip-voice', icon: '🗣', label: 'Stimme' });
  return t;
});
