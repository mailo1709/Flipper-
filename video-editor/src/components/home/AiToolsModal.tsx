import { useEffect, useState } from 'react';
import Modal from '../Modal';
import { modelStatus } from '../../subtitles/model';
import { useUI } from '../../store/uiStore';

const TOOLS: { icon: string; name: string; how: string; status: 'ok' | 'model' | 'soon' | 'no' }[] = [
  { icon: '💬', name: 'Automatische Untertitel (Wort für Wort)', how: 'Editor → Text → Auto-Untertitel', status: 'model' },
  { icon: '🎙', name: 'Stimme säubern (Rauschen weg, Lautheit angleichen)', how: 'Audio-Clip antippen → Audio → Stimme säubern', status: 'ok' },
  { icon: '🥁', name: 'Tempo-Erkennung (BPM) für Musik', how: 'Läuft automatisch beim Import, Suche nach BPM in Musik', status: 'ok' },
  { icon: '🗣', name: 'Stimm-Effekte (Roboter, Monster, Helium …)', how: 'Audio-Clip antippen → Audio → Stimm-Effekt', status: 'ok' },
  { icon: '🟩', name: 'Greenscreen entfernen (Chroma-Key)', how: 'Clip antippen → Freistellen', status: 'ok' },
  { icon: '✂️', name: 'Hintergrund entfernen / Personen freistellen', how: 'In Arbeit (lokales Modell)', status: 'soon' },
  { icon: '🔇', name: 'Stille automatisch herausschneiden', how: 'In Arbeit', status: 'soon' },
  { icon: '🎬', name: 'Szenen erkennen & automatisch teilen', how: 'In Arbeit', status: 'soon' },
  { icon: '🎵', name: 'Schnitte im Takt der Musik (Beat-Sync)', how: 'In Arbeit', status: 'soon' },
  { icon: '🎨', name: 'Automatische Farbkorrektur', how: 'In Arbeit', status: 'soon' },
  { icon: '🎥', name: 'KI-Videos erzeugen', how: 'Nicht möglich: braucht Rechenzentren mit großen Grafikkarten. Ein iPhone/iPad im Browser schafft das offline nicht.', status: 'no' },
];

export default function AiToolsModal({ onClose }: { onClose: () => void }) {
  const [model, setModel] = useState<boolean | null>(null);
  useEffect(() => { modelStatus().then((s) => setModel(s.ready)).catch(() => setModel(false)); }, []);
  const badge = (s: typeof TOOLS[number]['status']) =>
    s === 'ok' ? <span className="chip !bg-emerald-600/30 !text-emerald-300">bereit</span>
      : s === 'model' ? (model ? <span className="chip !bg-emerald-600/30 !text-emerald-300">bereit</span> : <span className="chip !bg-amber-600/30 !text-amber-300">Modell laden</span>)
      : s === 'soon' ? <span className="chip">bald</span> : <span className="chip !bg-rose-700/30 !text-rose-300">nicht möglich</span>;
  return (
    <Modal title="✨ KI-Werkzeuge (alles auf dem Gerät)" onClose={onClose}>
      <div className="flex flex-col gap-2" data-testid="ai-tools">
        <p className="text-xs text-slate-400">Alle Werkzeuge laufen direkt auf deinem Gerät – ohne Internet, ohne Cloud.</p>
        {TOOLS.map((t) => (
          <div key={t.name} className="panel px-3 py-2 flex gap-3 items-start">
            <div className="text-2xl">{t.icon}</div>
            <div className="flex-1 min-w-0"><div className="text-sm font-semibold">{t.name}</div><div className="text-[11px] text-slate-400">{t.how}</div></div>
            {badge(t.status)}
          </div>
        ))}
        {model === false && <button className="btn" onClick={() => { onClose(); useUI.getState().setModal('downloads'); }}>⬇️ Untertitel-Modell im Download-Center laden</button>}
      </div>
    </Modal>
  );
}
