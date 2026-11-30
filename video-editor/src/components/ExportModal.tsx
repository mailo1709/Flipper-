import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { useProject, projectDuration, saveNow } from '../store/projectStore';
import { exportProject, detectCapabilities, exportDims, type ExportResult } from '../export/exporter';
import { writeFile } from '../storage/files';
import { fmtBytes } from '../storage/persist';
import { db } from '../db/db';
import { fmtTime } from './format';
import { pause, requestStill } from '../engine/player';
import { toast } from '../store/uiStore';
import { exportRange } from '../store/timelineActions';

const RESOLUTIONS = [
  { short: 720, label: '720p' },
  { short: 1080, label: '1080p' },
  { short: 1440, label: '2K' },
  { short: 2160, label: '4K' },
];
const FPS = [24, 25, 30, 50, 60, 120];
const QUALITIES = [
  { id: 'std', label: 'Standard', factor: 0.7 },
  { id: 'high', label: 'Hoch', factor: 1 },
  { id: 'max', label: 'Maximal', factor: 1.4 },
  { id: 'manual', label: 'Eigene Bitrate', factor: 1 },
];

/** Automatische Bitrate: 12 Mbit/s bei 1080p30, skaliert mit Pixelzahl und Bildrate */
export function autoBitrate(W: number, H: number, fps: number) {
  return 12e6 * ((W * H) / (1080 * 1920)) ** 0.85 * (fps / 30) ** 0.6;
}

export default function ExportModal({ onClose }: { onClose: () => void }) {
  const project = useProject((s) => s.project)!;
  const [caps, setCaps] = useState<{ video: boolean; videoCodec?: string; audio: boolean; hevc?: boolean; fps120?: boolean; uhd?: boolean } | null>(null);
  const [codec, setCodec] = useState<'h264' | 'hevc'>('h264');
  const range = exportRange();
  const [onlyRange, setOnlyRange] = useState(!!range);
  const [q, setQ] = useState('high');
  const [res, setRes] = useState(1080);
  const [fps, setFps] = useState(project.data.fps || 30);
  const [manual, setManual] = useState(12);
  const { W, H } = exportDims(project.data.width, project.data.height, res);
  const bitrate = q === 'manual' ? manual * 1e6 : autoBitrate(W, H, fps) * QUALITIES.find((x) => x.id === q)!.factor;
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
        bitrate: codec === 'hevc' && q !== 'manual' ? bitrate * 0.6 : bitrate, short: res, fps, codec,
        range: onlyRange && range ? range : undefined,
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
        <div className="text-sm text-slate-300">{W} × {H} · {fps} fps · {((codec === 'hevc' && q !== 'manual' ? 0.6 : 1) * bitrate / 1e6).toFixed(1)} Mbit/s · {codec === 'hevc' ? 'HEVC' : 'H.264'} + AAC · MP4 · Länge {fmtTime(onlyRange && range ? range.to - range.from : dur, true)}</div>
        {caps && (
          <div className="text-xs flex flex-wrap gap-2">
            <span className={`chip ${caps.video ? '!bg-emerald-500/20 !text-emerald-300' : '!bg-amber-500/20 !text-amber-300'}`}>Video: {caps.video ? `WebCodecs ${caps.videoCodec}` : 'ffmpeg.wasm (langsamer)'}</span>
            <span className={`chip ${caps.audio ? '!bg-emerald-500/20 !text-emerald-300' : '!bg-amber-500/20 !text-amber-300'}`}>Ton: {caps.audio ? 'WebCodecs AAC' : 'ffmpeg.wasm AAC'}</span>
          </div>
        )}
        {!progress && !result && (
          <>
            <div className="label">Auflösung</div>
            <div className="flex flex-wrap gap-1.5">
              {RESOLUTIONS.map((r) => <button key={r.short} className={res === r.short ? 'opt-on' : 'opt'} onClick={() => setRes(r.short)} data-testid={`res-${r.short}`}>{r.label}</button>)}
            </div>
            {res >= 2160 && caps?.uhd === false && <p className="text-xs text-hot">4K ist auf diesem Gerät mit Hardware-Kodierung nicht möglich – es wird der langsame Weg (ffmpeg) benutzt.</p>}
            {res >= 1440 && <p className="text-xs text-amber-300">2K/4K: dauert deutlich länger und braucht viel Arbeitsspeicher. Ältere iPhones schaffen 4K evtl. nicht – dann wird automatisch der langsamere Weg genutzt.</p>}
            <div className="label">Bilder pro Sekunde</div>
            <div className="flex flex-wrap gap-1.5">
              {FPS.map((f) => <button key={f} className={fps === f ? 'opt-on' : 'opt'} disabled={f === 120 && caps?.fps120 === false} onClick={() => setFps(f)} data-testid={`fps-${f}`}>{f} fps</button>)}
            </div>
            {fps === 120 && <p className="text-xs text-amber-300">120 fps: doppelt so viele Bilder – der Export dauert etwa doppelt so lange. TikTok zeigt höchstens 60 fps.</p>}
            <div className="label">Format</div>
            <div className="flex flex-wrap gap-1.5">
              <button className={codec === 'h264' ? 'opt-on' : 'opt'} onClick={() => setCodec('h264')} data-testid="codec-h264">MP4 · H.264 (empfohlen)</button>
              <button className={codec === 'hevc' ? 'opt-on' : 'opt'} disabled={!caps?.hevc} onClick={() => setCodec('hevc')} data-testid="codec-hevc">MP4 · HEVC (kleiner){caps && !caps.hevc ? ' – nicht verfügbar' : ''}</button>
            </div>
            <p className="text-[11px] text-slate-500">MOV und ProRes kann ein Browser nicht erzeugen. MP4 öffnet sich überall (Fotos, TikTok, Instagram, YouTube, Schnittprogramme am PC).</p>
            <div className="label">Qualität (Bitrate)</div>
            <div className="flex flex-wrap gap-1.5">
              {QUALITIES.map((x) => <button key={x.id} className={q === x.id ? 'opt-on' : 'opt'} onClick={() => setQ(x.id)} data-testid={`q-${x.id}`}>{x.label}</button>)}
            </div>
            {q === 'manual' && (
              <label className="flex items-center gap-3 text-sm"><input type="range" min={2} max={80} step={1} value={manual} onChange={(e) => setManual(+e.target.value)} className="flex-1" data-testid="bitrate" /> {manual} Mbit/s</label>
            )}
            {range && (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyRange} onChange={(e) => setOnlyRange(e.target.checked)} data-testid="export-range" /> Nur den Bereich In–Out ({range.from.toFixed(1)}–{range.to.toFixed(1)} s)</label>
            )}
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
            <video src={result.url} controls playsInline className="w-48 bg-black rounded-lg self-center" style={{ aspectRatio: `${W}/${H}` }} />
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
