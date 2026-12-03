// Kamera-Studio: iPhone als drahtlose Kamera + Mikrofon für das iPad (WebRTC im lokalen Netz, Kopplung per QR-Code)
import { useEffect, useRef, useState } from 'react';
import { CamLink, readCaps, type CamCfg, type CamStatus, type Msg } from '../../camlink/link';
import { pairUrl } from '../../camlink/signal';
import { QrCode, QrScanner } from '../../camlink/qr';
import { recorderMime } from '../../ui/useMic';
import { importFiles } from '../../library/importer';
import { addAsset } from '../../store/actions';
import { useProject } from '../../store/projectStore';
import { toast } from '../../store/uiStore';
import { fmtBytes } from '../../storage/persist';
import { fmtTime } from '../format';

const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast('Code kopiert', 'ok'); } catch { prompt('Code kopieren:', t); } };
const isPhone = () => Math.min(screen.width, screen.height) < 600;

export default function CameraStudio({ onClose, code }: { onClose: () => void; code?: string }) {
  const [role, setRole] = useState<'host' | 'cam' | null>(code ? 'cam' : null);
  return (
    <div className="fixed inset-0 z-[60] bg-ink-950 flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} data-testid="camera-studio">
      <div className="flex items-center gap-2 px-3 h-12 shrink-0 border-b border-ink-800 bg-ink-900">
        <b className="text-sm">📷 Kamera-Studio</b>
        <span className="text-xs text-slate-400 truncate">{role === 'host' ? '· dieses Gerät = Bildschirm' : role === 'cam' ? '· dieses Gerät = Kamera' : ''}</span>
        <span className="flex-1" />
        <button className="w-10 h-10 grid place-items-center rounded-lg bg-ink-700" onClick={onClose} aria-label="Schließen">✕</button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {!role && (
          <div className="max-w-xl mx-auto p-4 flex flex-col gap-3">
            <p className="text-sm text-slate-300">Nutze dein iPhone als drahtlose Kamera und Mikrofon (auch mit EarPods) für das iPad. Beide Geräte müssen im <b>selben WLAN</b> sein. Auf dem Schiff am besten den <b>Persönlichen Hotspot des iPhones</b> einschalten und das iPad damit verbinden. Es wird kein Internet gebraucht.</p>
            <button className={`${isPhone() ? 'opt' : 'opt-on'} !py-4 text-left`} onClick={() => setRole('host')} data-testid="cam-role-host"><b>🖥 Dieses Gerät ist der Bildschirm</b><div className="text-xs opacity-80">iPad: Livebild sehen, steuern, Aufnahmen in die Timeline</div></button>
            <button className={`${isPhone() ? 'opt-on' : 'opt'} !py-4 text-left`} onClick={() => setRole('cam')} data-testid="cam-role-cam"><b>📱 Dieses Gerät ist die Kamera</b><div className="text-xs opacity-80">iPhone: filmt in voller Qualität und schickt die Aufnahme ans iPad</div></button>
            <p className="text-[11px] text-slate-500">Alternativen ohne Kopplung: Auf dem iPhone filmen und per AirDrop ans iPad senden, danach im Data Center importieren. Oder die Kamera des iPads direkt im Teleprompter nutzen.</p>
          </div>
        )}
        {role === 'host' && <Host />}
        {role === 'cam' && <Cam initial={code} />}
      </div>
    </div>
  );
}

// ───────────────────────── iPad (Bildschirm) ─────────────────────────
interface Take { id: string; name: string; size: number; got: number; dur: number; done: boolean; assetId?: string }

function Host() {
  const link = useRef<CamLink | null>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [offer, setOffer] = useState('');
  const [err, setErr] = useState('');
  const [state, setState] = useState('neu');
  const [st, setSt] = useState<CamStatus | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [takes, setTakes] = useState<Take[]>([]);
  const [listen, setListen] = useState(false);
  const [auto, setAuto] = useState(true);
  const autoRef = useRef(auto); autoRef.current = auto;
  const connected = state === 'open' || state === 'connected';
  const remote = useRef<MediaStream | null>(null);
  useEffect(() => { if (connected && vid.current && remote.current && vid.current.srcObject !== remote.current) { vid.current.srcObject = remote.current; vid.current.play().catch(() => {}); } });

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        // Safari gibt die eigenen Netzwerkadressen erst nach einer Kamera-Freigabe heraus
        const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }).catch(() => null);
        s?.getTracks().forEach((t) => t.stop());
        const l = new CamLink('host'); link.current = l;
        l.onState = (s) => { if (!dead) setState(s); };
        l.onTrack = (ms) => { remote.current = ms; if (vid.current) { vid.current.srcObject = null; vid.current.srcObject = ms; vid.current.play().catch(() => {}); } };
        l.onMsg = (m: Msg) => { if (m.t === 'st') setSt(m.s); else if (m.t === 'err') toast('iPhone: ' + m.m, 'error'); };
        l.onFileProgress = (id, got, size) => setTakes((x) => x.some((t) => t.id === id) ? x.map((t) => (t.id === id ? { ...t, got, size } : t)) : [...x, { id, name: '…', size, got, dur: 0, done: false }]);
        l.onFile = async (meta, blob) => {
          const [a] = await importFiles([new File([blob], meta.name, { type: meta.mime })], 'user');
          setTakes((x) => x.map((t) => (t.id === meta.id ? { ...t, name: meta.name, dur: meta.dur, got: blob.size, done: true, assetId: a?.id } : t)));
          if (a && autoRef.current && useProject.getState().project) addAsset(a, meta.video ? {} : { track: 'voice' });
          toast(`Aufnahme übertragen: ${meta.name} (${fmtBytes(blob.size)})${autoRef.current && useProject.getState().project ? ' → Timeline' : ' → Data Center'}`, 'ok');
        };
        const code = await l.createOffer();
        if (!dead) setOffer(code);
      } catch (e: any) { setErr(String(e?.message || e)); }
    })();
    return () => { dead = true; link.current?.close(); };
  }, []);

  const accept = async (t: string) => {
    try { await link.current!.accept(t); setState('verbinde'); return true; }
    catch (e: any) { toast(String(e?.message || e), 'error'); return false; }
  };
  const cfg = (c: CamCfg) => link.current?.send({ t: 'cfg', c });
  const s = st?.settings ?? {};

  if (err) return <div className="p-4 text-hot text-sm" data-testid="cam-error">{err}</div>;
  if (!connected) return (
    <div className="max-w-4xl mx-auto p-4 grid md:grid-cols-2 gap-5">
      <div className="flex flex-col gap-2 items-center">
        <b className="self-start">1. Mit dem iPhone scannen</b>
        <p className="text-xs text-slate-400 self-start">iPhone-Kamera-App auf den Code richten und den Link öffnen. Oder in easyCut auf dem iPhone: Kamera-Studio → „Dieses Gerät ist die Kamera“.</p>
        {offer ? <QrCode text={pairUrl(offer)} testid="cam-offer" /> : <div className="w-[280px] h-[280px] grid place-items-center text-slate-400 text-sm">Wird vorbereitet …</div>}
        {offer && <button className="opt !min-h-[34px] !text-xs" onClick={() => copy(pairUrl(offer))} data-testid="cam-offer-copy">Link kopieren</button>}
      </div>
      <div className="flex flex-col gap-2 items-center">
        <b className="self-start">2. Antwort-Code vom iPhone hier scannen</b>
        {state === 'verbinde' ? <div className="text-sm text-slate-300 py-10" data-testid="cam-connecting">Verbinde … (beide Geräte im selben WLAN/Hotspot?)</div> : offer && (
          <>
            <QrScanner facing={facing} onText={accept} testid="cam-scan" />
            <button className="opt !min-h-[34px] !text-xs" onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>Kamera wechseln</button>
            <div className="flex gap-1.5 w-full max-w-[320px]">
              <input className="field flex-1 !text-xs" placeholder="…oder Code einfügen" value={answerText} onChange={(e) => setAnswerText(e.target.value)} data-testid="cam-answer" />
              <button className="opt !min-h-[36px] !text-xs" disabled={!answerText.trim()} onClick={() => accept(answerText)} data-testid="cam-answer-ok">OK</button>
            </div>
          </>
        )}
        {state === 'failed' && <p className="text-xs text-hot">Keine Verbindung. Schiffs-WLANs trennen Geräte oft voneinander – nutze den Persönlichen Hotspot des iPhones.</p>}
      </div>
    </div>
  );

  const freeTxt = st?.free != null ? fmtBytes(st.free) : '–';
  return (
    <div className="h-full flex flex-col lg:flex-row gap-3 p-3" data-testid="cam-live">
      <div className="flex-1 min-h-[240px] relative bg-black rounded-xl overflow-hidden">
        <video ref={vid} playsInline muted={!listen} autoPlay className="w-full h-full object-contain" data-testid="cam-remote" />
        <div className="absolute top-2 left-2 flex gap-1.5 text-xs">
          <span className="chip !bg-black/70">📱 {st?.device ?? 'iPhone'}</span>
          {s.width && <span className="chip !bg-black/70">{s.width}×{s.height} · {Math.round(s.frameRate ?? 0)} fps</span>}
          <span className="chip !bg-black/70">frei: {freeTxt}</span>
        </div>
        {st?.rec && <div className="absolute top-2 right-2 chip !bg-hot text-white font-bold" data-testid="cam-rec-on">● REC {fmtTime(st.recMs / 1000)}</div>}
        <div className="absolute bottom-2 left-2 right-2 h-2 rounded bg-black/60 overflow-hidden"><div className={`h-full ${st?.clip ? 'bg-hot' : 'bg-ok'}`} style={{ width: `${Math.round((st?.level ?? 0) * 100)}%` }} data-testid="cam-level" /></div>
      </div>
      <div className="lg:w-80 shrink-0 flex flex-col gap-2.5 text-sm">
        <button className={`!py-4 rounded-xl font-bold ${st?.rec ? 'bg-ink-700' : 'bg-hot text-white'}`} onClick={() => link.current?.send({ t: 'rec', on: !st?.rec })} data-testid="cam-rec">{st?.rec ? '■ Aufnahme stoppen' : '● Aufnahme starten'}</button>
        {st?.clip && <div className="text-hot text-xs font-bold">ÜBERSTEUERT – Mikrofon weiter weg</div>}
        <div className="flex flex-wrap gap-1.5">
          <button className="opt !min-h-[36px] !text-xs" disabled={st?.rec} onClick={() => cfg({ facing: s.facingMode === 'user' ? 'environment' : 'user' })} data-testid="cam-flip">🔄 Vorne/Hinten</button>
          <button className={st?.mode === 'audio' ? 'opt-on !min-h-[36px] !text-xs' : 'opt !min-h-[36px] !text-xs'} disabled={st?.rec} onClick={() => cfg({ mode: st?.mode === 'audio' ? 'av' : 'audio' })} data-testid="cam-audio-only">🎙 Nur Mikrofon</button>
          <button className={listen ? 'opt-on !min-h-[36px] !text-xs' : 'opt !min-h-[36px] !text-xs'} onClick={() => setListen(!listen)}>🎧 Mithören</button>
        </div>
        <div className="flex flex-wrap gap-1.5 items-center"><span className="text-xs text-slate-400 w-16">Auflösung</span>{([720, 1080, 2160] as const).map((r) => <button key={r} disabled={st?.rec} className={Math.min(s.width ?? 0, s.height ?? 0) === r ? 'opt-on !min-h-[32px] !text-xs' : 'opt !min-h-[32px] !text-xs'} onClick={() => cfg({ res: r })} data-testid={`cam-res-${r}`}>{r === 2160 ? '4K' : r + 'p'}</button>)}</div>
        <div className="flex flex-wrap gap-1.5 items-center"><span className="text-xs text-slate-400 w-16">Bildrate</span>{([24, 30, 60] as const).map((f) => <button key={f} disabled={st?.rec} className={Math.round(s.frameRate ?? 0) === f ? 'opt-on !min-h-[32px] !text-xs' : 'opt !min-h-[32px] !text-xs'} onClick={() => cfg({ fps: f })}>{f}</button>)}</div>
        {st?.caps.zoom && <label className="flex items-center gap-2 text-xs"><span className="w-16 text-slate-400">Zoom</span><input type="range" className="flex-1" min={st.caps.zoom.min} max={Math.min(st.caps.zoom.max, 10)} step={st.caps.zoom.step} value={s.zoom ?? 1} onChange={(e) => cfg({ zoom: +e.target.value })} data-testid="cam-zoom" />{(s.zoom ?? 1).toFixed(1)}×</label>}
        {st?.caps.torch && <button className={s.torch ? 'opt-on !min-h-[32px] !text-xs' : 'opt !min-h-[32px] !text-xs'} onClick={() => cfg({ torch: !s.torch })}>🔦 Licht</button>}
        {(['focusMode', 'exposureMode', 'whiteBalanceMode'] as const).map((k) => st?.caps[k] && (
          <label key={k} className="flex items-center gap-2 text-xs"><span className="w-16 text-slate-400">{k === 'focusMode' ? 'Fokus' : k === 'exposureMode' ? 'Belichtung' : 'Weißabgl.'}</span>
            <select className="field !py-1 !text-xs flex-1" value={s[k] ?? ''} onChange={(e) => cfg({ [k]: e.target.value })}>{st.caps[k]!.map((m) => <option key={m} value={m}>{m === 'continuous' ? 'automatisch' : m === 'manual' ? 'manuell' : m === 'single-shot' ? 'einmal' : m}</option>)}</select></label>
        ))}
        {(['exposureCompensation', 'focusDistance', 'colorTemperature'] as const).map((k) => st?.caps[k] && (
          <label key={k} className="flex items-center gap-2 text-xs"><span className="w-16 text-slate-400">{k === 'exposureCompensation' ? 'Helligkeit' : k === 'focusDistance' ? 'Schärfe' : 'Farbtemp.'}</span>
            <input type="range" className="flex-1" min={st.caps[k]!.min} max={st.caps[k]!.max} step={st.caps[k]!.step} value={s[k] ?? st.caps[k]!.min} onChange={(e) => cfg({ [k]: +e.target.value })} /></label>
        ))}
        {st && !st.caps.focusMode && !st.caps.exposureMode && !st.caps.whiteBalanceMode && <p className="text-[11px] text-slate-500">Fokus, Belichtung und Weißabgleich stellt das iPhone automatisch ein. Safari gibt diese Regler für Web-Apps (noch) nicht frei.</p>}
        <p className="text-[11px] text-slate-500">Mikrofon: {st?.mic ?? '–'} (EarPods am iPhone werden automatisch genutzt)</p>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} data-testid="cam-auto" /> Aufnahmen direkt in die Timeline{useProject.getState().project ? '' : ' (kein Projekt offen → nur Data Center)'}</label>
        <div className="flex flex-col gap-1" data-testid="cam-takes">
          {takes.map((t, i) => (
            <div key={t.id} className="panel px-2 py-1.5 text-xs flex items-center gap-2" data-testid="cam-take" data-done={t.done ? '1' : '0'}>
              <b>{i + 1}.</b><span className="flex-1 truncate">{t.done ? t.name : 'Wird übertragen …'}{t.dur ? ` · ${fmtTime(t.dur)}` : ''}</span>
              <span className={t.done ? 'text-ok' : 'text-slate-400'}>{t.done ? '✓ ' + fmtBytes(t.size) : `${Math.round((t.got / Math.max(1, t.size)) * 100)} %`}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── iPhone (Kamera) ─────────────────────────
function Cam({ initial }: { initial?: string }) {
  const link = useRef<CamLink | null>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const cfgRef = useRef<CamCfg>({ facing: 'environment', res: 1080, fps: 30, mode: 'av' });
  const rec = useRef<{ mr: MediaRecorder; chunks: Blob[]; at: number } | null>(null);
  const meter = useRef<{ ctx: AudioContext; an: AnalyserNode; buf: Float32Array } | null>(null);
  const [answer, setAnswer] = useState('');
  const [phase, setPhase] = useState<'scan' | 'answer' | 'live'>('scan');
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState('');
  const [recOn, setRecOn] = useState(false);
  const [sent, setSent] = useState<{ id: string; name: string; blob: Blob; p: number; ok: boolean }[]>([]);
  const level = useRef({ v: 0, clipAt: 0 });

  const meterFor = (s: MediaStream) => {
    meter.current?.ctx.close().catch(() => {});
    meter.current = null;
    const a = s.getAudioTracks()[0];
    if (!a) return;
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AC();
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    ctx.createMediaStreamSource(new MediaStream([a])).connect(an);
    meter.current = { ctx, an, buf: new Float32Array(an.fftSize) };
  };

  const openMedia = async () => {
    const c = cfgRef.current;
    const h = c.res ?? 1080;
    const ns = await navigator.mediaDevices.getUserMedia({
      video: c.mode === 'audio' ? false : { facingMode: { ideal: c.facing }, width: { ideal: Math.round((h * 16) / 9) }, height: { ideal: h }, frameRate: { ideal: c.fps } },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = ns;
    if (vid.current) { vid.current.srcObject = ns; vid.current.play().catch(() => {}); }
    meterFor(ns);
    await attachTracks();
  };
  const attachTracks = async () => {
    const ns = stream.current, pc = link.current?.pc;
    if (ns && pc && link.current?.dc?.readyState === 'open') {
      const senders = pc.getSenders();
      for (const kind of ['video', 'audio'] as const) {
        const tr = ns.getTracks().find((t) => t.kind === kind) ?? null;
        const sd = senders.find((x) => x.track?.kind === kind || (x as any).__kind === kind);
        if (sd) await sd.replaceTrack(tr);
        else if (tr) { const n = pc.addTrack(tr, ns); (n as any).__kind = kind; }
      }
    }
  };

  const applyLive = async (c: CamCfg) => {
    const v = stream.current?.getVideoTracks()[0];
    if (!v) return;
    const adv: any = {};
    for (const k of ['zoom', 'torch', 'focusMode', 'exposureMode', 'whiteBalanceMode', 'exposureCompensation', 'focusDistance', 'colorTemperature'] as const) if ((c as any)[k] !== undefined) adv[k] = (c as any)[k];
    if (Object.keys(adv).length) await v.applyConstraints({ advanced: [adv] }).catch((e) => link.current?.send({ t: 'err', m: 'Einstellung nicht möglich: ' + (e?.message || e) }));
  };

  const startRec = () => {
    const s = stream.current; if (!s || rec.current) return;
    const video = s.getVideoTracks().length > 0;
    const mime = recorderMime(video);
    const h = Math.min(s.getVideoTracks()[0]?.getSettings().height ?? 1080, s.getVideoTracks()[0]?.getSettings().width ?? 1080);
    const mr = new MediaRecorder(s, { mimeType: mime || undefined, videoBitsPerSecond: video ? (h >= 2000 ? 40e6 : h >= 1000 ? 16e6 : 8e6) : undefined, audioBitsPerSecond: 192000 });
    const r = { mr, chunks: [] as Blob[], at: performance.now() };
    mr.ondataavailable = (e) => { if (e.data.size) r.chunks.push(e.data); };
    mr.onstop = async () => {
      const dur = (performance.now() - r.at) / 1000;
      const type = mr.mimeType || mime || (video ? 'video/mp4' : 'audio/mp4');
      const blob = new Blob(r.chunks, { type });
      const ext = /webm/.test(type) ? 'webm' : video ? 'mp4' : 'm4a';
      const d = new Date();
      const name = `iPhone ${video ? 'Video' : 'Ton'} ${d.toLocaleTimeString('de-DE').replace(/:/g, '-')}.${ext}`;
      const id = Math.random().toString(36).slice(2, 10);
      setSent((x) => [...x, { id, name, blob, p: 0, ok: false }]);
      send(id, name, blob, dur, video);
    };
    mr.start(1000);
    rec.current = r; setRecOn(true);
  };
  const send = (id: string, name: string, blob: Blob, dur: number, video: boolean) =>
    link.current?.sendFile({ id, name, mime: blob.type, size: blob.size, dur, video }, blob, (n) => setSent((x) => x.map((t) => (t.id === id ? { ...t, p: n / blob.size } : t))))
      .catch((e) => setErr('Übertragung: ' + (e?.message || e)));
  const stopRec = () => { rec.current?.mr.stop(); rec.current = null; setRecOn(false); };

  const begin = async (code: string) => {
    try {
      setErr('');
      await openMedia(); // Freigabe zuerst (Safari gibt sonst keine Netzwerkadressen heraus)
      const l = new CamLink('cam'); link.current = l;
      l.onState = async (s) => {
        if (s === 'open') { setPhase('live'); await attachTracks(); }
        if (s === 'closed' || s === 'failed' || s === 'disconnected') setErr(s === 'failed' ? 'Verbindung fehlgeschlagen – gleiches WLAN / Hotspot?' : 'Verbindung getrennt');
      };
      l.onMsg = async (m) => {
        if (m.t === 'rec') { if (m.on) startRec(); else stopRec(); }
        if (m.t === 'got') setSent((x) => x.map((t) => (t.id === m.id ? { ...t, ok: true, p: 1 } : t)));
        if (m.t === 'cfg') {
          const big = ['facing', 'res', 'fps', 'mode'].some((k) => (m.c as any)[k] !== undefined);
          if (big && rec.current) { l.send({ t: 'err', m: 'Während der Aufnahme nicht möglich' }); return; }
          cfgRef.current = { ...cfgRef.current, ...m.c };
          if (big) await openMedia().catch((e) => l.send({ t: 'err', m: String(e?.message || e) }));
          else await applyLive(m.c);
        }
      };
      const a = await l.answer(code);
      setAnswer(a); setPhase('answer');
      if (location.hash.startsWith('#cam=')) history.replaceState(null, '', location.pathname + location.search);
      return true;
    } catch (e: any) { setErr(String(e?.message || e)); return false; }
  };

  useEffect(() => { if (vid.current && stream.current && vid.current.srcObject !== stream.current) { vid.current.srcObject = stream.current; vid.current.play().catch(() => {}); } });
  useEffect(() => { if (initial) begin(initial); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Status an das iPad
  useEffect(() => {
    const iv = setInterval(async () => {
      const m = meter.current;
      if (m) { m.an.getFloatTimeDomainData(m.buf as any); let pk = 0; for (const x of m.buf) pk = Math.max(pk, Math.abs(x)); level.current.v = Math.max(pk, level.current.v * 0.7); if (pk > 0.98) level.current.clipAt = performance.now(); }
      const l = link.current; const s = stream.current;
      if (!l || l.dc?.readyState !== 'open' || !s) return;
      const v = s.getVideoTracks()[0], a = s.getAudioTracks()[0];
      const est = await navigator.storage?.estimate?.().catch(() => undefined);
      l.send({ t: 'st', s: { rec: !!rec.current, recMs: rec.current ? performance.now() - rec.current.at : 0, level: level.current.v, clip: performance.now() - level.current.clipAt < 1500, free: est?.quota != null ? est.quota - (est.usage ?? 0) : undefined, caps: readCaps(v), settings: (v?.getSettings() ?? {}) as any, mode: cfgRef.current.mode ?? 'av', mic: a?.label || 'Mikrofon', device: /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Kamera-Gerät' } });
    }, 400);
    return () => { clearInterval(iv); stream.current?.getTracks().forEach((t) => t.stop()); meter.current?.ctx.close().catch(() => {}); link.current?.close(); };
  }, []);

  if (phase === 'scan') return (
    <div className="max-w-md mx-auto p-4 flex flex-col gap-3 items-center">
      <b className="self-start">QR-Code auf dem iPad scannen</b>
      {!initial && <QrScanner facing="environment" onText={begin} testid="cam-scan-phone" />}
      {initial && !err && <div className="text-sm text-slate-300 py-6">Verbinde mit dem iPad …</div>}
      <div className="flex gap-1.5 w-full"><input className="field flex-1 !text-xs" placeholder="…oder Code/Link einfügen" value={paste} onChange={(e) => setPaste(e.target.value)} /><button className="opt !text-xs" disabled={!paste.trim()} onClick={() => begin(paste)}>OK</button></div>
      {err && <p className="text-sm text-hot" data-testid="cam-error">{err}</p>}
    </div>
  );
  return (
    <div className="h-full flex flex-col gap-2 p-3">
      <div className="relative flex-1 min-h-[200px] bg-black rounded-xl overflow-hidden">
        <video ref={vid} playsInline muted autoPlay className="w-full h-full object-cover" data-testid="cam-local" />
        {recOn && <div className="absolute top-2 right-2 chip !bg-hot text-white font-bold">● REC</div>}
        {phase === 'answer' && (
          <div className="absolute inset-0 bg-ink-950/95 flex flex-col items-center justify-center gap-2 p-3">
            <b>Diesen Code mit dem iPad scannen</b>
            <QrCode text={answer} size={Math.min(320, window.innerWidth - 48)} testid="cam-answer-qr" />
            <button className="opt !min-h-[34px] !text-xs" onClick={() => copy(answer)}>Code kopieren</button>
            <p className="text-[11px] text-slate-400 text-center">Tipp: Helligkeit hochdrehen. Der Code verschwindet, sobald die Verbindung steht.</p>
          </div>
        )}
      </div>
      {phase === 'live' && (
        <div className="flex items-center gap-2" data-testid="cam-phone-live">
          <span className="text-xs text-ok flex-1">● Verbunden mit dem iPad</span>
          <button className={`px-5 h-12 rounded-full font-bold ${recOn ? 'bg-ink-700' : 'bg-hot text-white'}`} onClick={() => (recOn ? stopRec() : startRec())}>{recOn ? '■ Stopp' : '● Aufnahme'}</button>
        </div>
      )}
      {sent.map((t) => (
        <div key={t.id} className="panel px-2 py-1.5 text-xs flex items-center gap-2">
          <span className="flex-1 truncate">{t.name}</span>
          <span className={t.ok ? 'text-ok' : 'text-slate-400'}>{t.ok ? '✓ am iPad' : `${Math.round(t.p * 100)} %`}</span>
          {!t.ok && <button className="opt !min-h-[28px] !text-[11px]" onClick={() => { const u = URL.createObjectURL(t.blob); const a = document.createElement('a'); a.href = u; a.download = t.name; a.click(); }}>Sichern</button>}
        </div>
      ))}
      {err && <p className="text-sm text-hot" data-testid="cam-error">{err}</p>}
    </div>
  );
}
