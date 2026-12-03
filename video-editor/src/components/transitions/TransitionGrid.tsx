// Übergangs-Auswahl mit bewegten Vorschaubildern: oben „Beliebt“, darunter alle
import { useState } from 'react';
import type { TransitionType } from '../../types';
import { TRANSITIONS, POPULAR_TRANSITIONS } from '../../engine/effects';
import TransitionTile, { NoTransitionTile } from './TransitionTile';

export default function TransitionGrid({ value, disabled, onPick }: { value?: TransitionType; disabled?: boolean; onPick: (t: TransitionType | undefined) => void }) {
  const [tab, setTab] = useState<'popular' | 'all'>(value && !POPULAR_TRANSITIONS.includes(value) ? 'all' : 'popular');
  const list = tab === 'popular' ? POPULAR_TRANSITIONS.map((id) => TRANSITIONS.find((t) => t.type === id)!).filter(Boolean) : TRANSITIONS;
  return (
    <div className="flex flex-col gap-2" data-testid="transition-grid">
      <div className="flex gap-1.5">
        <button className={tab === 'popular' ? 'opt-on' : 'opt'} onClick={() => setTab('popular')} data-testid="tr-tab-popular">Beliebt</button>
        <button className={tab === 'all' ? 'opt-on' : 'opt'} onClick={() => setTab('all')} data-testid="tr-tab-all">Alle ({TRANSITIONS.length})</button>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-6 gap-1.5">
        <NoTransitionTile active={!value} disabled={disabled} onClick={() => onPick(undefined)} />
        {list.map((t) => <TransitionTile key={t.type} type={t.type} label={t.label} icon={t.icon} active={value === t.type} disabled={disabled} onClick={() => onPick(t.type)} />)}
      </div>
    </div>
  );
}
