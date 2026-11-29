import { useEffect, useState } from 'react';
import Modal from './Modal';
import { useProject } from '../store/projectStore';
import { useUI, toast } from '../store/uiStore';
import { modelStatus } from '../subtitles/model';
import { renderSpeech, transcribe, buildCards, cardsToClips } from '../subtitles/transcribe';

const STYLES = ['Karaoke-Untertitel', 'Untertitel', 'Gelb TikTok', 'Grusel-Untertitel', 'Minimal'];

export default function SubtitlesModal({ onClose }: { onClose: () => void }) {
  const [ready, setReady] = useState<boolean | null>(null);
  const [lang, setLang] = useState('german');
  const [style, setStyle] = useState(STYLES[0]);
  const [onlyVoice, setOnlyVoice] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => { modelStatus().then((s) => setReady(s.ready)); }, []);

  const run = async () => {
    const st = useProject.getState();
    if (!st.project) return;
    setPreview(null);
    try {
      setStatus('Ton wird vorbereitet …');
      const t0 = performance.now();
      const { audio } = await renderSpeech(st.project.data, onlyVoice);
      const r = await transcribe(audio, lang, setStatus);
      const cards = buildCards(r.chunks, r.level);
      if (!cards.length) throw new Error('Keine Sprache erkannt.');
      const clips = cardsToClips(cards, style);
      useProject.getState().commit((d) => { d.clips = d.clips.filter((c) => !c.autoSub).concat(clips); });
      setPreview(r.text.trim());
      toast(`${clips.length} Untertitel erstellt (${((performance.now() - t0) / 1000).toFixed(0)} s)`, 'ok');
      setStatus(null);
    } catch (e: any) {
      setStatus(null);
      console.error('Untertitel-Fehler:', e?.message || e);
      toast('Untertitel: ' + e.message, 'error');
    }
  };

  return (
    <Modal title="🗣 Auto-Untertitel (offline)" onClose={status ? undefined : onClose}>
      <div className="flex flex-col gap-4" data-testid="subtitles">
        {ready === false && (
          <div className="rounded-xl bg-amber-500/15 text-amber-200 p-3 text-sm">
            Das Spracherkennungs-Modell (Whisper tiny, ca. 45 MB) ist noch nicht geladen. Lade es einmalig zu Hause im
            <button className="underline ml-1" onClick={() => { onClose(); useUI.getState().setModal('downloads'); }}>Download-Center</button>.
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {[['german', 'Deutsch'], ['english', 'Englisch'], ['auto', 'Automatisch']].map(([id, l]) => <button key={id} className={lang === id ? 'opt-on' : 'opt'} onClick={() => setLang(id)} data-testid={`lang-${id}`}>{l}</button>)}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STYLES.map((s) => <button key={s} className={style === s ? 'opt-on' : 'opt'} onClick={() => setStyle(s)}>{s}</button>)}
        </div>
        <label className="flex items-center gap-2 text-sm min-h-[44px]"><input type="checkbox" className="w-5 h-5" checked={onlyVoice} onChange={(e) => setOnlyVoice(e.target.checked)} /> Nur Voiceover-Spur (sonst auch Ton aus Videos)</label>
        <button className="opt-on !py-3" disabled={!ready || !!status} onClick={run} data-testid="subs-run">{status ?? 'Untertitel erstellen'}</button>
        {preview && <div className="text-xs text-slate-400" data-testid="subs-text">Erkannt: „{preview}“</div>}
        <p className="text-[11px] text-slate-500">Läuft komplett auf dem Gerät. 60 s Sprache brauchen auf einem iPhone je nach Modell ca. 20–60 s. Die Untertitel lassen sich danach antippen und bearbeiten; das gelbe Wort folgt deiner Stimme.</p>
      </div>
    </Modal>
  );
}
