// Eine Übergangs-Kachel mit laufender Vorschau
import { useEffect } from 'react';
import { useTransitionPreviews, requestTransitionPreview, PREVIEW_FRAMES } from '../../engine/transitionPreview';

export default function TransitionTile({ type, label, icon, active, disabled, onClick }: { type: string; label: string; icon: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  const url = useTransitionPreviews((s) => s.urls[type]);
  useEffect(() => { requestTransitionPreview(type); }, [type]);
  return (
    <button disabled={disabled} onClick={onClick} data-testid={`tr-${type}`} aria-pressed={!!active}
      className={`flex flex-col items-center gap-1 p-1 rounded-xl border text-[11px] leading-tight disabled:opacity-40 transition ${active ? 'border-white bg-white/10' : 'border-ink-700 bg-ink-800 hover:bg-ink-700'}`}>
      <div className="w-full aspect-[3/4] rounded-lg overflow-hidden bg-black grid place-items-center text-lg">
        {url
          ? <div className="w-full h-full tr-sprite" data-testid="tr-preview" style={{ backgroundImage: `url(${url})`, backgroundSize: `${PREVIEW_FRAMES * 100}% 100%`, animationTimingFunction: `steps(${PREVIEW_FRAMES - 1}, jump-none)` }} />
          : <span className="opacity-60">{icon}</span>}
      </div>
      <span className="truncate w-full text-center">{label}</span>
    </button>
  );
}

/** „Kein Übergang“-Kachel */
export function NoTransitionTile({ active, disabled, onClick }: { active?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button disabled={disabled} onClick={onClick} data-testid="tr-none"
      className={`flex flex-col items-center gap-1 p-1 rounded-xl border text-[11px] disabled:opacity-40 ${active ? 'border-white bg-white/10' : 'border-ink-700 bg-ink-800 hover:bg-ink-700'}`}>
      <div className="w-full aspect-[3/4] rounded-lg bg-ink-900 grid place-items-center text-xl text-slate-400">✕</div>
      <span>Keiner</span>
    </button>
  );
}
