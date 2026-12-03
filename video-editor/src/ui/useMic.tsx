// Mikrofon (+ optional Kamera) öffnen und Pegel messen – mit Übersteuerungswarnung
import { useEffect, useRef, useState } from 'react';
import { getAudioContext, unlockAudio } from '../engine/audioContext';

export interface MicState { stream: MediaStream | null; level: number; peak: number; clipping: boolean; error: string | null }

export function useMic(opts: { video: boolean; facing?: 'user' | 'environment'; clean?: boolean }) {
  const [st, setSt] = useState<MicState>({ stream: null, level: 0, peak: 0, clipping: false, error: null });
  const clipAt = useRef(0);
  useEffect(() => {
    let raf = 0, alive = true;
    let stream: MediaStream | null = null;
    let src: MediaStreamAudioSourceNode | null = null;
    unlockAudio();
    const clean = opts.clean ?? true;
    navigator.mediaDevices?.getUserMedia({
      audio: { echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean } as MediaTrackConstraints,
      video: opts.video ? { facingMode: opts.facing ?? 'user', width: { ideal: 1920 }, height: { ideal: 1080 } } : false,
    }).then((s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      const ctx = getAudioContext();
      src = ctx.createMediaStreamSource(s);
      const an = ctx.createAnalyser(); an.fftSize = 1024; src.connect(an);
      const buf = new Float32Array(an.fftSize);
      let pk = 0, last = 0;
      const loop = (now: number) => {
        an.getFloatTimeDomainData(buf);
        let sum = 0, mx = 0;
        for (let i = 0; i < buf.length; i++) { sum += buf[i] * buf[i]; mx = Math.max(mx, Math.abs(buf[i])); }
        const db = 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-8);
        pk = Math.max(mx, pk * 0.97);
        if (mx > 0.98) clipAt.current = now;
        if (now - last > 50) { last = now; setSt({ stream: s, level: Math.max(0, Math.min(1, (db + 60) / 60)), peak: pk, clipping: now - clipAt.current < 800, error: null }); }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }).catch((e) => setSt((x) => ({ ...x, error: (opts.video ? 'Kamera/Mikrofon' : 'Mikrofon') + ' nicht verfügbar: ' + (e?.message || e) + '. Zugriff in den Safari-Einstellungen erlauben.' })));
    return () => { alive = false; cancelAnimationFrame(raf); src?.disconnect(); stream?.getTracks().forEach((t) => t.stop()); };
  }, [opts.video, opts.facing, opts.clean]);
  return st;
}

export function LevelMeter({ level, peak, clipping }: { level: number; peak: number; clipping: boolean }) {
  return (
    <div>
      <div className="flex justify-between text-[11px] text-slate-400 mb-0.5"><span>Pegel</span>{clipping && <span className="text-hot font-bold" data-testid="clip-warn">ÜBERSTEUERT – leiser sprechen oder weiter weg</span>}</div>
      <div className="h-3 rounded bg-ink-950 overflow-hidden relative" data-testid="level-meter">
        <div className="h-full transition-[width] duration-75" style={{ width: `${level * 100}%`, background: 'linear-gradient(to right, #22c55e 0%, #22c55e 65%, #eab308 80%, #ef4444 95%)' }} />
        <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${Math.min(100, peak * 100)}%` }} />
      </div>
    </div>
  );
}

/** Passendes Aufnahmeformat (Safari: MP4, Chrome: WebM) */
export function recorderMime(video: boolean): string {
  const MR: any = (window as any).MediaRecorder;
  const list = video ? ['video/mp4', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm'] : ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  for (const m of list) if (MR?.isTypeSupported?.(m)) return m;
  return '';
}
