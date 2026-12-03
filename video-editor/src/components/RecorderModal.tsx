import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { getAudioContext, unlockAudio } from '../engine/audioContext';
import { useProject } from '../store/projectStore';
import { play, pause } from '../engine/player';
import { saveBlobAsset } from '../library/importer';
import { probeAudio } from '../library/thumbs';
import { addAsset } from '../store/actions';
import { toast } from '../store/uiStore';
import { fmtTime } from './format';
import { processVoice } from '../library/audioTools';
import { putAsset } from '../engine/assets';

type Phase = 'setup' | 'countdown' | 'recording' | 'paused' | 'saving';

function pickMime() {
  const MR: any = (window as any).MediaRecorder;
  if (!MR) return null;
  for (const m of ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm']) if (MR.isTypeSupported?.(m)) return m;
  return '';
}

export default function RecorderModal({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [withPlayback, setWithPlayback] = useState(true);
  const [useCountdown, setUseCountdown] = useState(true);
  const [autoClean, setAutoClean] = useState(true);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startAt = useRef(0);
  const t0 = useRef(0);
  const clipping = useRef(0);
  const pausedMs = useRef(0);
  const pausedAt = useRef(0);

  useEffect(() => {
    let raf = 0;
    let src: MediaStreamAudioSourceNode | null = null;
    unlockAudio();
    navigator.mediaDevices?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as any })
      .then((stream) => {
        streamRef.current = stream;
        const ctx = getAudioContext();
        src = ctx.createMediaStreamSource(stream);
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        src.connect(an);
        const buf = new Float32Array(an.fftSize);
        let pk = 0;
        const loop = () => {
          an.getFloatTimeDomainData(buf);
          let sum = 0, mx = 0;
          for (let i = 0; i < buf.length; i++) { sum += buf[i] * buf[i]; mx = Math.max(mx, Math.abs(buf[i])); }
          const rms = Math.sqrt(sum / buf.length);
          const db = 20 * Math.log10(rms + 1e-8);
          setLevel(Math.max(0, Math.min(1, (db + 60) / 60)));
          pk = Math.max(mx, pk * 0.97);
          setPeak(pk);
          if (mx > 0.98) clipping.current = Date.now();
          raf = requestAnimationFrame(loop);
        };
        loop();
      })
      .catch((e) => setErr('Mikrofon nicht verfügbar: ' + (e?.message || e) + '. Erlaube den Mikrofonzugriff in den Safari-Einstellungen.'));
    return () => {
      cancelAnimationFrame(raf);
      src?.disconnect();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;
    const iv = setInterval(() => setElapsed((performance.now() - t0.current - pausedMs.current) / 1000), 100);
    return () => clearInterval(iv);
  }, [phase]);

  const beginRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    const mime = pickMime();
    if (mime === null) { setErr('MediaRecorder wird nicht unterstützt.'); return; }
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 160000 } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    rec.onstop = finish;
    recRef.current = rec;
    startAt.current = useProject.getState().time;
    rec.start(250);
    t0.current = performance.now();
    pausedMs.current = 0;
    setPhase('recording');
    if (withPlayback) play({ skipTrack: 'voice', from: startAt.current });
  };

  const start = () => {
    if (!useCountdown) return beginRecording();
    setPhase('countdown');
    let n = 3;
    setCount(n);
    const iv = setInterval(() => {
      n--;
      if (n <= 0) { clearInterval(iv); beginRecording(); } else setCount(n);
    }, 1000);
  };

  /** Pause: Aufnahme und Wiedergabe anhalten; Weiter: an derselben Stelle fortsetzen */
  const pauseRec = () => {
    if (recRef.current?.state !== 'recording') return;
    recRef.current.pause();
    pausedAt.current = performance.now();
    pause();
    setPhase('paused');
  };
  const resumeRec = () => {
    if (recRef.current?.state !== 'paused') return;
    pausedMs.current += performance.now() - pausedAt.current;
    recRef.current.resume();
    setPhase('recording');
    if (withPlayback) play({ skipTrack: 'voice', from: startAt.current + (performance.now() - t0.current - pausedMs.current) / 1000 });
  };

  const stop = () => {
    if (recRef.current?.state === 'paused') recRef.current.resume();
    recRef.current?.stop();
    pause();
    setPhase('saving');
  };

  async function finish() {
    try {
      const type = recRef.current?.mimeType || 'audio/mp4';
      const blob = new Blob(chunks.current, { type });
      const ext = type.includes('webm') ? '.webm' : '.m4a';
      let duration = (performance.now() - t0.current - pausedMs.current) / 1000, peaks: number[] | undefined;
      try { const p = await probeAudio(blob); duration = p.duration; peaks = p.peaks; } catch {}
      const n = new Date();
      let asset = await saveBlobAsset(blob, { title: `Voiceover ${n.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`, category: 'voice', ext, duration, peaks });
      if (autoClean) {
        try { putAsset(asset); asset = await processVoice(asset, { denoise: true, normalize: true, fx: 'clean' }); } catch (e) { console.warn('Säubern fehlgeschlagen', e); }
      }
      addAsset(asset, { track: 'voice', at: startAt.current });
      useProject.getState().setTime(startAt.current + duration);
      toast('Voiceover gespeichert', 'ok');
      onClose();
    } catch (e: any) {
      setErr('Speichern fehlgeschlagen: ' + e.message);
      setPhase('setup');
    }
  }

  const clip = Date.now() - clipping.current < 800;
  return (
    <Modal title="🎙️ Voiceover aufnehmen" onClose={phase === 'setup' ? onClose : undefined}>
      <div className="flex flex-col gap-4">
        {err && <div className="text-sm text-hot">{err}</div>}
        <div>
          <div className="flex justify-between text-xs text-slate-400 mb-1"><span>Pegel</span>{clip && <span className="text-hot font-bold">ÜBERSTEUERT – weiter weg vom Mikro</span>}</div>
          <div className="h-5 rounded bg-ink-950 overflow-hidden relative" data-testid="level-meter">
            <div className="h-full transition-[width] duration-75" style={{ width: `${level * 100}%`, background: 'linear-gradient(to right, #22c55e 0%, #22c55e 65%, #eab308 80%, #ef4444 95%)' }} />
            <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${Math.min(100, peak * 100)}%` }} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Ideal: beim Sprechen im grünen bis gelben Bereich.</div>
        </div>
        {phase === 'setup' && (
          <>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={withPlayback} onChange={(e) => setWithPlayback(e.target.checked)} /> Video während der Aufnahme abspielen (Kopfhörer empfohlen)</label>
            <label className="flex items-center gap-2 text-sm min-h-[44px]"><input type="checkbox" checked={useCountdown} onChange={(e) => setUseCountdown(e.target.checked)} /> 3-Sekunden-Countdown</label>
            <label className="flex items-center gap-2 text-sm min-h-[44px]"><input type="checkbox" checked={autoClean} onChange={(e) => setAutoClean(e.target.checked)} data-testid="auto-clean" /> Automatisch säubern & Lautheit angleichen</label>
            <p className="text-xs text-slate-400">Aufnahme startet am Abspielkopf ({fmtTime(useProject.getState().time, true)}).</p>
            <button className="btn-danger !py-4 !text-lg" onClick={start} disabled={!!err && !streamRef.current} data-testid="rec-start">● Aufnahme starten</button>
          </>
        )}
        {phase === 'countdown' && <div className="text-7xl font-black text-center py-6 text-warn">{count}</div>}
        {(phase === 'recording' || phase === 'paused') && (
          <>
            <div className="text-center">
              <span className={`inline-block w-3 h-3 rounded-full mr-2 ${phase === 'paused' ? 'bg-warn' : 'bg-hot animate-pulse'}`} />
              <span className="text-3xl font-bold tabular-nums">{fmtTime(elapsed, true)}</span>
              {phase === 'paused' && <div className="text-warn text-sm mt-1" data-testid="rec-paused">Pausiert – „Weiter“ setzt die Aufnahme fort</div>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {phase === 'recording'
                ? <button className="btn !py-4 !text-lg" onClick={pauseRec} data-testid="rec-pause">❚❚ Pause</button>
                : <button className="btn !py-4 !text-lg" onClick={resumeRec} data-testid="rec-resume">● Weiter</button>}
              <button className="btn !py-4 !text-lg" onClick={stop} data-testid="rec-stop">■ Stopp & speichern</button>
            </div>
          </>
        )}
        {phase === 'saving' && <div className="text-center text-slate-300">Speichere …</div>}
      </div>
    </Modal>
  );
}
