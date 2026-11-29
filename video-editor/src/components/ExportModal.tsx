import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { useProject, projectDuration, saveNow } from '../store/projectStore';
import { exportProject, detectCapabilities, type ExportResult } from '../export/exporter';
import { writeFile } from '../storage/files';
import { fmtBytes } from '../storage/persist';
import { db } from '../db/db';
import { fmtTime } from './format';
import { pause, requestStill } from '../engine/player';
import { toast } from '../store/uiStore';

const QUALITIES = [
  { id: 'std', label: 'Standard (8 Mbit/s)', bitrate: 8e6 },
  { id: 'high', label: 'Hoch (12 Mbit/s)', bitrate: 12e6 },
  { id: 'max', label: 'Maximal (16 Mbit/s)', bitrate: 16e6 },
];

export default function ExportModal({ onClose }: { onClose: () => void }) {
  const project = useProject((s) => s.project)!;
  const [caps, setCaps] = useState<{ video: boolean; videoCodec?: string; audio: boolean } | null>(null);
  const [q, setQ] = useState('high');
  const [res, setRes] = useState<1080 | 720>(1080);
  const [fps, setFps] = useState<30 | 60>(30);
  const [forceFF, setForceFF] = useState(false);
  const [progress, setProgress] = useState<{ p: number; label: string } | null>(null);
  const [result, setResult] = useState<(ExportResult & { url: string }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const started = useRef(0);
  const dur = projectDuration(project.data);

  useEffect(() => { pause(); detectCapabilities().then(setCaps); }, []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const run = async () => {
    setErr(null);
    setResult(null);
    abort.current = new AbortController();
    started.current = performance.now();
    await saveNow();
    // Bildschirm wach halten, damit Safari den Export nicht pausiert
    let wake: any = null;
    try { wake = await (navigator as any).wakeLock?.request('screen'); } catch {}
    try {
      const r = await exportProject(project, {
        bitrate: QUALITIES.find((x) => x.id === q)!.bitrate * (res === 720 ? 0.55 : 1) * (fps === 60 ? 1.5 : 1),
        width: res, fps,
        signal: abort.current.signal,
        forceFFmpeg: forceFF,
        onProgress: (p, label) => setProgress({ p, label }),
      });
      const safe = project.name.replace(/[^\wäöüÄÖÜß -]+/g, '').trim() || 'video';
      writeFile(`exports/${safe}.mp4`, r.blob).catch(() => {});
      if (r.thumb) await db.projects.update(project.id, { thumb: r.thumb }).catch(() => {});
      setResult({ ...r, url: URL.createObjectURL(r.blob) });
    } catch (e: any) {
      if (e?.name === 'AbortError') toast('Export abgebrochen');
      else { console.error(e); setErr(String(e?.message || e)); }
    } finally {
      wake?.release?.().catch?.(() => {});
      setProgress(null);
      requestStill();
    }
  };

  const fileName = `${project.name.replace(/[^\wäöüÄÖÜß -]+/g, '').trim() || 'video'}.mp4`;
  const share = async () => {
    if (!result) return;
    const file = new File([result.blob], fileName, { type: 'video/mp4' });
    try {
      if ((navigator as any).canShare?.({ files: [file] })) await navigator.share({ files: [file], title: project.name });
      else download();
    } catch (e: any) { if (e?.name !== 'AbortError') download(); }
  };
  const download = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.url; a.download = fileName; a.click();
  };

  const elapsed = (performance.now() - started.current) / 1000;
  const eta = progress && progress.p > 0.03 ? elapsed / progress.p - elapsed : null;

  return (
    <Modal title="📤 Video exportieren" onClose={progress ? undefined : onClose} wide>
      <div className="flex flex-col gap-4">
        <div className="text-sm text-slate-300">{res} × {res === 1080 ? 1920 : 1280} · {fps} fps · H.264 + AAC · Länge {fmtTime(dur, true)}</div>
        {caps && (
          <div className="text-xs flex flex-wrap gap-2">
            <span className={`chip ${caps.video ? '!bg-emerald-500/20 !text-emerald-300' : '!bg-amber-500/20 !text-amber-300'}`}>Video: {caps.video ? `WebCodecs ${caps.videoCodec}` : 'ffmpeg.wasm (langsamer)'}</span>
            <span className={`chip ${caps.audio ? '!bg-emerald-500/20 !text-emerald-300' : '!bg-amber-500/20 !text-amber-300'}`}>Ton: {caps.audio ? 'WebCodecs AAC' : 'ffmpeg.wasm AAC'}</span>
          </div>
        )}
        {!progress && !result && (
          <>
            <div className="flex flex-wrap gap-1.5">
              <button className={res === 1080 ? 'opt-on' : 'opt'} onClick={() => setRes(1080)} data-testid="res-1080">1080p</button>
              <button className={res === 720 ? 'opt-on' : 'opt'} onClick={() => setRes(720)} data-testid="res-720">720p</button>
              <span className="w-2" />
              <button className={fps === 30 ? 'opt-on' : 'opt'} onClick={() => setFps(30)}>30 fps</button>
              <button className={fps === 60 ? 'opt-on' : 'opt'} onClick={() => setFps(60)} data-testid="fps-60">60 fps</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUALITIES.map((x) => <button key={x.id} className={q === x.id ? 'opt-on' : 'opt'} onClick={() => setQ(x.id)}>{x.label}</button>)}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={forceFF} onChange={(e) => setForceFF(e.target.checked)} /> ffmpeg.wasm erzwingen (nur zum Testen, deutlich langsamer)</label>
            <button className="btn-primary !py-4 !text-lg" onClick={run} disabled={dur <= 0 || !caps} data-testid="export-start">Export starten</button>
            <p className="text-xs text-slate-500">Tipp: Während des Exports die App im Vordergrund lassen und das iPad nicht sperren.</p>
          </>
        )}
        {progress && (
          <div className="flex flex-col gap-2">
            <div className="text-sm">{progress.label}</div>
            <div className="h-3 rounded bg-ink-950 overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${progress.p * 100}%` }} /></div>
            <div className="text-xs text-slate-400 flex justify-between"><span>{Math.round(progress.p * 100)} %</span><span>{eta !== null ? `noch ca. ${fmtTime(eta)}` : ''}</span></div>
            <button className="btn" onClick={() => abort.current?.abort()}>Abbrechen</button>
          </div>
        )}
        {err && <div className="text-sm text-hot">Fehler: {err}</div>}
        {result && (
          <div className="flex flex-col sm:flex-row gap-4" data-testid="export-done">
            <video src={result.url} controls playsInline className="w-48 aspect-[9/16] bg-black rounded-lg self-center" />
            <div className="flex flex-col gap-2 flex-1">
              <div className="text-sm text-emerald-300 font-semibold">✓ Fertig in {fmtTime(result.seconds)}</div>
              <div className="text-xs text-slate-400">{fmtBytes(result.blob.size)} · {result.method}</div>
              <button className="btn-primary !py-3" onClick={share}>📲 Teilen / In Fotos sichern</button>
              <button className="btn !py-3" onClick={download}>⬇️ Herunterladen (Dateien-App)</button>
              <button className="btn-ghost" onClick={() => setResult(null)}>Nochmal exportieren</button>
              <p className="text-xs text-slate-500">„Teilen“ → „Video sichern“ legt das Video in die Fotos-App. Von dort lädst du es später in TikTok hoch.</p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
