// Voiceover/Skript → passende Bilder je Satz + Untertitel + Musik unter der Stimme
import { useEffect, useState } from 'react';
import { useProject } from '../../store/projectStore';
import { useUI, toast } from '../../store/uiStore';
import { haptic } from '../../ui/haptics';
import { modelStatus } from '../../subtitles/model';
import { STYLES, type Style } from '../../ai/director';
import { produceFromVoice } from '../../store/voiceActions';
import type { MusicChoice } from '../../store/directorActions';
import { readyVoices, type Voice } from '../../tts/voices';
import { clipStatus } from '../../vision/clipModel';
import { autoTag } from '../../vision/tagger';
import { db } from '../../db/db';
import { getAsset } from '../../engine/assets';
import { directorSources } from '../../store/directorActions';

const SUBS = ['Karaoke-Untertitel', 'Untertitel', 'Gelb TikTok', 'Minimal'];

export default function VoiceTab({ onDone }: { onDone?: () => void }) {
  const voice = useProject((s) => !!s.project?.data.clips.some((c) => c.track === 'voice'));
  const [whisper, setWhisper] = useState<boolean | null>(null);
  const [script, setScript] = useState('');
  const [library, setLibrary] = useState(true);
  const [subtitles, setSubtitles] = useState(true);
  const [subStyle, setSubStyle] = useState(SUBS[0]);
  const [music, setMusic] = useState<MusicChoice>('auto');
  const [style, setStyle] = useState<Style>('ausgewogen');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState<{ p: number; label: string } | null>(null);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voiceId, setVoiceId] = useState<string>('');
  const [speed, setSpeed] = useState(1);
  const [vision, setVision] = useState(false);
  useEffect(() => {
    modelStatus().then((s) => setWhisper(s.ready)).catch(() => setWhisper(false));
    readyVoices().then(setVoices).catch(() => {});
    clipStatus().then((s) => setVision(s.ready)).catch(() => {});
  }, []);
  const ui = useUI.getState();

  const run = async () => {
    setBusy({ p: 0, label: 'Start …' });
    try {
      const r = await produceFromVoice({ script, library, subtitles, subStyle, music, style, title, voiceId: voiceId || undefined, speed }, (p, label) => setBusy({ p, label }));
      haptic('heavy');
      toast(`Fertig: ${r.sentences} Sätze → ${r.shots} Bilder (${r.matched} passend zum Text) · ${r.source}`, 'ok');
      onDone?.();
    } catch (e: any) { toast(String(e?.message || e), 'error'); }
    finally { setBusy(null); }
  };

  const tagAll = async () => {
    setBusy({ p: 0, label: 'Bilder werden angesehen …' });
    try {
      const d = useProject.getState().project?.data;
      const ids = new Set<string>([...((d?.aiDirector?.assetIds as string[] | undefined) ?? []), ...(d ? directorSources(d) : [])]);
      const own = await db.assets.where('category').equals('user').toArray();
      const list = [...[...ids].map((id) => getAsset(id)).filter((a): a is NonNullable<typeof a> => !!a), ...own.filter((a) => !ids.has(a.id) && !a.aiTags)].slice(0, 120);
      const r = await autoTag(list, (p, label) => setBusy({ p, label }));
      toast(`${r.tagged} Medien verschlagwortet (z. B. ${Object.values(r.tags)[0]?.join(', ') ?? '–'})`, 'ok');
    } catch (e: any) { toast('Bild-KI: ' + String(e?.message || e), 'error'); }
    finally { setBusy(null); }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="ki-voice">
      <p className="text-sm text-slate-300">
        Die KI hört dein Voiceover ab (oder liest dein Skript), teilt es in Sätze und legt zu jedem Satz ein passendes Video oder Bild – genau so lange, wie du darüber sprichst.
        Dazu Untertitel und leise Musik unter der Stimme.
      </p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className={`rounded-xl p-2.5 ${voice ? 'bg-ok/15 text-ok' : 'bg-ink-900 text-slate-300'}`} data-testid="vo-status">
          {voice ? '✓ Voiceover vorhanden' : 'Noch kein Voiceover'}
          {!voice && <button className="underline ml-1" onClick={() => { ui.setModal('record'); }}>Jetzt aufnehmen</button>}
        </div>
        <div className={`rounded-xl p-2.5 ${whisper ? 'bg-ok/15 text-ok' : 'bg-ink-900 text-slate-300'}`} data-testid="vo-whisper">
          {whisper ? '✓ Spracherkennung bereit' : whisper === false ? <>Spracherkennung nicht geladen – <button className="underline" onClick={() => ui.setModal('downloads')}>Download-Center</button> (oder Skript eintippen)</> : '…'}
        </div>
      </div>
      {vision && !busy && <button className="opt self-start" onClick={tagAll} data-testid="vo-autotag">🏷 Meine Clips automatisch erkennen (Bild-KI)</button>}
      <label className="flex flex-col gap-1">
        <span className="text-xs text-slate-400">Skript {voice ? '(optional – hilft ohne Spracherkennung)' : '(Pflicht ohne Voiceover)'}</span>
        <textarea className="field min-h-[110px]" value={script} onChange={(e) => setScript(e.target.value)} placeholder={'Unser Schiff legt im Hafen ab.\nDraußen nur noch Meer und Wellen.\nAbends gibt es ein riesiges Buffet.'} data-testid="vo-script" />
      </label>
      <div className="flex flex-col gap-1.5" data-testid="vo-speaker">
        <span className="text-xs text-slate-400">Sprecher</span>
        <div className="flex flex-wrap gap-1.5">
          <button className={!voiceId ? 'opt-on' : 'opt'} onClick={() => setVoiceId('')} data-testid="vo-own">🎤 Meine Aufnahme</button>
          {voices.map((v) => <button key={v.id} className={voiceId === v.id ? 'opt-on' : 'opt'} onClick={() => setVoiceId(v.id)} data-testid={`vo-tts-${v.id}`}>🗣 {v.label}</button>)}
        </div>
        {!voices.length && <span className="text-[11px] text-slate-500">Skript vorlesen lassen? Eine Offline-Stimme (ca. 20–65 MB) gibt es im <button className="underline" onClick={() => ui.setModal('downloads')}>Download-Center</button>.</span>}
        {voiceId && (
          <label className="flex items-center gap-2 text-xs text-slate-300">Tempo
            <input type="range" min={0.75} max={1.3} step={0.05} value={speed} onChange={(e) => setSpeed(+e.target.value)} className="flex-1" />
            <span className="w-10 text-right">{Math.round(speed * 100)} %</span>
          </label>
        )}
        {!!voiceId && voice && <span className="text-[11px] text-warn">Die vorgelesene Stimme ersetzt die Voiceover-Spur (rückgängig machbar, deine Aufnahme bleibt in der Mediathek).</span>}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-slate-400">Stil</span>
        <div className="grid grid-cols-3 gap-1.5">{STYLES.map((s) => <button key={s.id} className={style === s.id ? 'opt-on' : 'opt'} onClick={() => setStyle(s.id)}>{s.label}</button>)}</div>
      </div>
      <div className="grid grid-cols-2 gap-x-3">
        <label className="flex items-center gap-2 text-sm min-h-[40px]"><input type="checkbox" className="w-5 h-5" checked={library} onChange={(e) => setLibrary(e.target.checked)} data-testid="vo-library" /> Auch Medien aus dem Data Center</label>
        <label className="flex items-center gap-2 text-sm min-h-[40px]"><input type="checkbox" className="w-5 h-5" checked={subtitles} onChange={(e) => setSubtitles(e.target.checked)} data-testid="vo-subs" /> Untertitel</label>
        <label className="flex items-center gap-2 text-sm min-h-[40px]"><input type="checkbox" className="w-5 h-5" checked={music !== 'none'} onChange={(e) => setMusic(e.target.checked ? 'auto' : 'none')} data-testid="vo-music" /> Musik (leise unter der Stimme)</label>
      </div>
      {subtitles && <div className="flex flex-wrap gap-1.5">{SUBS.map((s) => <button key={s} className={subStyle === s ? 'opt-on' : 'opt'} onClick={() => setSubStyle(s)}>{s}</button>)}</div>}
      <input className="field" placeholder="Titel am Anfang (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
      {busy ? (
        <div className="flex flex-col gap-1.5" data-testid="vo-busy">
          <div className="text-xs text-slate-300">{busy.label}</div>
          <div className="h-2 rounded bg-ink-950 overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${Math.round(busy.p * 100)}%` }} /></div>
        </div>
      ) : (
        <button className="opt-on !py-3" disabled={(!!voiceId || !voice) && !script.trim()} onClick={run} data-testid="vo-run">🎙 Video aus {voiceId ? 'Skript (vorgelesen)' : voice ? 'Voiceover' : 'Skript'} erstellen</button>
      )}
      <p className="text-[11px] text-slate-500">
        Die Zuordnung „Satz → Bild“ nutzt Titel, Stichwörter und Ordner deiner Medien (z. B. „Meer“, „Schiff“, „Buffet“). Gib deinen Clips im Data Center Stichwörter,
        dann passt es besser. Ohne Treffer kommen die Medien der Reihe nach. Alles läuft auf dem Gerät; Originale werden nicht verändert, ↶ macht alles rückgängig.
      </p>
    </div>
  );
}
