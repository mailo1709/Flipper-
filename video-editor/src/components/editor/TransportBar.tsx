import { useProject, projectDuration } from '../../store/projectStore';
import { useUI } from '../../store/uiStore';
import { togglePlay, seek } from '../../engine/player';
import { haptic } from '../../ui/haptics';
import { fmtTime } from '../format';

export default function TransportBar() {
  const time = useProject((s) => s.time);
  const playing = useProject((s) => s.playing);
  const dur = useProject((s) => (s.project ? projectDuration(s.project.data) : 0));
  const canUndo = useProject((s) => s.past.length > 0);
  const canRedo = useProject((s) => s.future.length > 0);
  return (
    <div className="flex items-center gap-1 px-2 h-12 shrink-0 bg-ink-900">
      <span className="tabular-nums text-xs text-slate-300 w-[92px]">{fmtTime(time, true)} <span className="text-slate-500">/ {fmtTime(dur)}</span></span>
      <div className="flex-1" />
      <button className="w-11 h-11 grid place-items-center text-lg" onClick={() => seek(0)} aria-label="Zum Anfang">⏮</button>
      <button className="w-12 h-12 rounded-full bg-white text-ink-950 text-xl grid place-items-center" onClick={() => { haptic('tap'); togglePlay(); }} data-testid="play" aria-label="Abspielen">
        {playing ? '❚❚' : '▶'}
      </button>
      <button className="w-11 h-11 grid place-items-center text-lg" onClick={() => useUI.getState().setFullscreen(true)} aria-label="Vollbild">⛶</button>
      <div className="flex-1" />
      <button className="w-11 h-11 grid place-items-center text-xl disabled:opacity-30" onClick={() => useProject.getState().undo()} disabled={!canUndo} aria-label="Rückgängig">↶</button>
      <button className="w-11 h-11 grid place-items-center text-xl disabled:opacity-30" onClick={() => useProject.getState().redo()} disabled={!canRedo} aria-label="Wiederholen">↷</button>
    </div>
  );
}
