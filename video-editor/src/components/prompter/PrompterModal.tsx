// Teleprompter + Aufnahme: Skript groß anzeigen, je Abschnitt aufnehmen (Ton oder Kamera), Takes wählen, in die Timeline legen
import { useEffect, useMemo, useRef, useState } from 'react';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { haptic } from '../../ui/haptics';
import { useMic, LevelMeter, recorderMime } from '../../ui/useMic';
import { saveBlobAsset, importFiles } from '../../library/importer';
import { probeAudio } from '../../library/thumbs';
import { putAsset } from '../../engine/assets';
import { chosenTake, progress, estimateSeconds, type PrompterSection } from '../../prompter/sections';
import { addTake, chooseTake, deleteTake, placeTakes, setScript } from '../../store/prompterActions';
import { fmtTime } from '../format';

type Phase = 'idle' | 'countdown' | 'rec' | 'paused' | 'saving';
const EMPTY: PrompterSection[] = [];

export default function PrompterModal({ onClose }: { onClose: () => void }) {
  const pr = useProject((s) => s.project?.data.prompter);
  const sections = pr?.sections ?? EMPTY;
  const [edit, setEdit] = useState(!sections.length);
  const [draft, setDraft] = useState(pr?.script ?? '');
  const [mode, setMode] = useState<'satz' | 'absatz'>(pr?.mode ?? 'absatz');
  const [camera, setCamera] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [font, setFont] = useState(34);
  const [speed, setSpeed] = useState(40); // Pixel pro Sekunde
  const [mirror, setMirror] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [cur, setCur] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [autoNext, setAutoNext] = useState(true);
  const [trim, setTrim] = useState(true);
  const mic = useMic({ video: camera, facing });
  const view = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const t0 = useRef(0), paused = useRef(0), pausedAt = useRef(0);
  const prog = useMemo(() => progress(sections), [sections]);
  const section = sections[cur];

  useEffect(() => { if (preview.current && mic.stream && camera) preview.current.srcObject = mic.stream; }, [mic.stream, camera]);
  useEffect(() => { if (cur >= sections.length) setCur(Math.max(0, sections.length - 1)); }, [sections.length, cur]);

  // Automatisches Scrollen
  useEffect(() => {
    if (!scrolling) return;
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const el = view.current;
      if (el) {
        el.scrollTop += (speed * (now - last)) / 1000;
        // Aktuellen Abschnitt nachführen (für Liste und Aufnahme)
        const kids = [...el.querySelectorAll<HTMLElement>('[data-sec]')];
        const mid = el.scrollTop + el.clientHeight * 0.3;
        const i = kids.findIndex((k) => k.offsetTop + k.offsetHeight > mid);
        if (i >= 0 && i !== cur && phase !== 'rec') setCur(i);
      }
      last = now; raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scrolling, speed, cur, phase]);

  useEffect(() => {
    if (phase !== 'rec') return;
    const iv = setInterval(() => setElapsed((performance.now() - t0.current - paused.current) / 1000), 100);
    return () => clearInterval(iv);
  }, [phase]);

  const jump = (i: number) => {
    setCur(i);
    const el = view.current?.querySelector<HTMLElement>(`[data-sec="${i}"]`);
    if (el && view.current) view.current.scrollTop = el.offsetTop - view.current.clientHeight * 0.18;
  };

  const begin = () => {
    if (!mic.stream || !section) return;
    const mime = recorderMime(camera);
    const r = new MediaRecorder(mic.stream, mime ? { mimeType: mime, audioBitsPerSecond: 160000, ...(camera ? { videoBitsPerSecond: 8_000_000 } : {}) } : undefined);
    chunks.current = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    r.onstop = () => save(section.id, r.mimeType || mime);
    rec.current = r;
    r.start(250);
    t0.current = performance.now(); paused.current = 0;
    setPhase('rec');
    jump(cur);
    setScrolling(true);
    haptic('tap');
  };
  const start = () => {
    setPhase('countdown');
    let n = 3; setCount(n);
    const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); begin(); } else setCount(n); }, 800);
  };
  const pauseRec = () => { if (rec.current?.state === 'recording') { rec.current.pause(); pausedAt.current = performance.now(); setScrolling(false); setPhase('paused'); } };
  const resumeRec = () => { if (rec.current?.state === 'paused') { paused.current += performance.now() - pausedAt.current; rec.current.resume(); setScrolling(true); setPhase('rec'); } };
  const stop = () => {
    if (rec.current?.state === 'paused') rec.current.resume();
    setScrolling(false); setPhase('saving'); rec.current?.stop();
  };

  async function save(sectionId: string, type: string) {
    try {
      const blob = new Blob(chunks.current, { type: type || (camera ? 'video/mp4' : 'audio/mp4') });
      const idx = sections.findIndex((s) => s.id === sectionId);
      const n = (sections[idx]?.takes.length ?? 0) + 1;
      const title = `Abschnitt ${idx + 1} · Versuch ${n}`;
      const webm = blob.type.includes('webm');
      if (camera) {
        const [a] = await importFiles([new File([blob], `${title}${webm ? '.webm' : '.mp4'}`, { type: blob.type })], 'user');
        if (!a) throw new Error('Video konnte nicht gespeichert werden');
        putAsset(a);
        addTake(sectionId, { assetId: a.id, kind: 'video', dur: a.duration ?? elapsed, at: Date.now() });
      } else {
        let duration = elapsed, peaks: number[] | undefined;
        try { const p = await probeAudio(blob); duration = p.duration; peaks = p.peaks; } catch { /* Schätzung behalten */ }
        const a = await saveBlobAsset(blob, { title, category: 'voice', ext: webm ? '.webm' : '.m4a', duration, peaks });
        putAsset(a);
        addTake(sectionId, { assetId: a.id, kind: 'audio', dur: duration, at: Date.now() });
      }
      toast(`${title} gespeichert`, 'ok');
      if (autoNext && idx < sections.length - 1) jump(idx + 1);
    } catch (e: any) { toast('Speichern fehlgeschlagen: ' + e.message, 'error'); }
    setPhase('idle');
  }

  const place = async () => {
    try { const n = await placeTakes({ trim, gap: 0.25 }); toast(`${n} Aufnahmen in der Timeline – mit ↶ rückgängig`, 'ok'); onClose(); }
    catch (e: any) { toast(e.message, 'error'); }
  };

  const busy = phase !== 'idle';
  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} data-testid="prompter">
      <div className="flex items-center gap-2 px-3 h-12 shrink-0 border-b border-ink-800 bg-ink-900">
        <b className="text-sm">📜 Teleprompter</b>
        <span className="text-xs text-slate-400" data-testid="prompter-progress">{prog.done}/{prog.total} aufgenommen · ca. {fmtTime(prog.seconds)}</span>
        <span className="flex-1" />
        {!busy && <button className="opt !min-h-[36px] !text-xs" onClick={() => setEdit((e) => !e)} data-testid="prompter-edit">{edit ? 'Fertig' : '✎ Skript'}</button>}
        {!busy && <button className="w-10 h-10 grid place-items-center rounded-lg bg-ink-700" onClick={onClose} aria-label="Schließen">✕</button>}
      </div>

      {edit ? (
        <div className="flex-1 min-h-0 p-3 flex flex-col gap-2 overflow-y-auto">
          <p className="text-sm text-slate-300">Skript einfügen oder schreiben. Jeder {mode === 'satz' ? 'Satz' : 'Absatz (Leerzeile dazwischen)'} wird ein eigener Abschnitt, den du einzeln aufnehmen kannst. Schon aufgenommene Abschnitte behalten ihre Aufnahmen, solange ihr Text gleich bleibt.</p>
          <div className="flex gap-1.5">
            <button className={mode === 'absatz' ? 'opt-on' : 'opt'} onClick={() => setMode('absatz')} data-testid="prompter-mode-absatz">Abschnitte = Absätze</button>
            <button className={mode === 'satz' ? 'opt-on' : 'opt'} onClick={() => setMode('satz')} data-testid="prompter-mode-satz">Abschnitte = Sätze</button>
          </div>
          <textarea className="field flex-1 min-h-[240px] !text-base" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={'Im Jahr 1912 stach die Titanic in See …\n\nNiemand ahnte, was in der Nacht geschehen würde …'} data-testid="prompter-script" />
          <button className="opt-on !py-3" disabled={!draft.trim()} onClick={() => { setScript(draft, mode); setEdit(false); setCur(0); }} data-testid="prompter-save">Übernehmen</button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex">
          {/* Szenenliste */}
          <aside className="hidden sm:flex w-64 shrink-0 flex-col border-r border-ink-800 bg-ink-950 overflow-y-auto" data-testid="prompter-list">
            {sections.map((s, i) => {
              const t = chosenTake(s);
              return (
                <div key={s.id} className={`p-2 border-b border-ink-800 ${i === cur ? 'bg-ink-800' : ''}`}>
                  <button className="text-left w-full text-xs" onClick={() => !busy && jump(i)} data-testid={`sec-${i}`} data-done={s.takes.length ? '1' : '0'}>
                    <span className={s.takes.length ? 'text-ok' : 'text-slate-500'}>{s.takes.length ? '✓' : '○'}</span> <b>{i + 1}.</b> <span className="text-slate-300">{s.text.slice(0, 60)}{s.text.length > 60 ? '…' : ''}</span>
                    <div className="text-[10px] text-slate-500">{t ? `${fmtTime(t.dur)} · ${s.takes.length} Versuch${s.takes.length > 1 ? 'e' : ''}` : `fehlt · ca. ${Math.round(estimateSeconds(s.text))} s`}</div>
                  </button>
                  {s.takes.length > 1 && i === cur && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {s.takes.map((_, k) => <button key={k} className={`px-2 h-7 rounded text-[11px] ${k === (s.chosen ?? s.takes.length - 1) ? 'bg-accent text-ink-950' : 'bg-ink-700'}`} onClick={() => chooseTake(s.id, k)} data-testid={`take-${i}-${k}`}>V{k + 1}</button>)}
                    </div>
                  )}
                  {s.takes.length > 0 && i === cur && !busy && <button className="text-[10px] text-hot mt-1" onClick={() => deleteTake(s.id, s.chosen ?? s.takes.length - 1)}>Gewählten Versuch löschen</button>}
                </div>
              );
            })}
          </aside>
          {/* Laufschrift */}
          <div className="relative flex-1 min-w-0">
            <div ref={view} className="absolute inset-0 overflow-y-auto px-6 sm:px-12" style={{ transform: mirror ? 'scaleX(-1)' : undefined }} data-testid="prompter-view"
              onPointerDown={() => phase === 'idle' && setScrolling(false)}>
              <div style={{ height: '18vh' }} />
              {sections.map((s, i) => (
                <p key={s.id} data-sec={i} className={`font-semibold leading-snug mb-8 transition-colors ${i === cur ? 'text-white' : 'text-slate-500'}`} style={{ fontSize: font }} onClick={() => !busy && jump(i)}>
                  <span className="text-xs align-top mr-2 text-accent">{i + 1}</span>{s.text}
                </p>
              ))}
              <div style={{ height: '70vh' }} />
            </div>
            <div className="absolute left-0 right-0 pointer-events-none border-t-2 border-accent/40" style={{ top: '18%' }} />
            {camera && <video ref={preview} muted playsInline autoPlay className="absolute right-3 top-3 w-36 sm:w-52 rounded-lg border border-ink-600 bg-black" style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }} data-testid="prompter-cam" />}
            {phase === 'countdown' && <div className="absolute inset-0 grid place-items-center text-8xl font-black text-warn bg-black/40">{count}</div>}
          </div>
        </div>
      )}

      {!edit && (
        <div className="shrink-0 border-t border-ink-800 bg-ink-900 p-2 flex flex-col gap-2">
          {mic.error ? <div className="text-xs text-hot">{mic.error}</div> : <LevelMeter level={mic.level} peak={mic.peak} clipping={mic.clipping} />}
          <div className="flex flex-wrap items-center gap-1.5">
            {phase === 'idle' && <>
              <button className="btn-danger !min-h-[44px] !px-4" disabled={!mic.stream || !section} onClick={start} data-testid="prompter-rec">● Abschnitt {cur + 1} aufnehmen</button>
              <button className="opt !min-h-[44px]" onClick={() => setScrolling((x) => !x)} data-testid="prompter-scroll">{scrolling ? '❚❚ Scrollen' : '▶ Scrollen'}</button>
              <button className="opt !min-h-[44px]" disabled={cur <= 0} onClick={() => jump(cur - 1)}>‹</button>
              <button className="opt !min-h-[44px]" disabled={cur >= sections.length - 1} onClick={() => jump(cur + 1)}>›</button>
            </>}
            {(phase === 'rec' || phase === 'paused') && <>
              <span className="text-sm tabular-nums mr-1"><span className={`inline-block w-2.5 h-2.5 rounded-full mr-1 ${phase === 'rec' ? 'bg-hot animate-pulse' : 'bg-warn'}`} />{fmtTime(elapsed, true)}</span>
              {phase === 'rec' ? <button className="opt !min-h-[44px]" onClick={pauseRec} data-testid="prompter-pause">❚❚ Pause</button> : <button className="opt !min-h-[44px]" onClick={resumeRec} data-testid="prompter-resume">● Weiter</button>}
              <button className="btn !min-h-[44px]" onClick={stop} data-testid="prompter-stop">■ Stopp</button>
            </>}
            {phase === 'saving' && <span className="text-sm text-slate-300">Speichere …</span>}
            <span className="flex-1" />
            <label className="text-[11px] text-slate-400 flex items-center gap-1">Schrift<input type="range" min={20} max={72} value={font} onChange={(e) => setFont(+e.target.value)} className="w-20" /></label>
            <label className="text-[11px] text-slate-400 flex items-center gap-1">Tempo<input type="range" min={10} max={140} value={speed} onChange={(e) => setSpeed(+e.target.value)} className="w-20" data-testid="prompter-speed" /></label>
          </div>
          {phase === 'idle' && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <label className="flex items-center gap-1"><input type="checkbox" checked={camera} onChange={(e) => setCamera(e.target.checked)} data-testid="prompter-camera" /> Mit Kamera</label>
              {camera && <button className="opt !min-h-[30px] !text-[11px]" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}>🔄 {facing === 'user' ? 'Frontkamera' : 'Rückkamera'}</button>}
              <label className="flex items-center gap-1"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> Spiegeln</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} /> Danach nächster Abschnitt</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} data-testid="prompter-trim" /> Pausen am Anfang/Ende entfernen</label>
              <span className="flex-1" />
              <button className="opt-on !min-h-[36px]" disabled={!prog.done} onClick={place} data-testid="prompter-place">⤵ In die Timeline ({prog.done})</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
