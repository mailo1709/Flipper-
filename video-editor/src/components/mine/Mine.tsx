// „Meine Sachen“: eigene Animationen, Presets und Vorlagen – anwenden (1 Tippen), speichern, umbenennen, löschen
import { useState } from 'react';
import type { Clip } from '../../types';
import { db } from '../../db/db';
import { useLive } from '../../hooks/useLive';
import { useProject } from '../../store/projectStore';
import { usePro } from '../../ui/proStore';
import { AnimPreview } from './AnimPreview';
import { AnimBuilder } from './AnimBuilder';
import { registerPanel } from '../panels/registry';
import { registerClipTools } from '../editor/clipTools';
import { Row, Seg } from '../inspector/controls';
import { ANIM_GROUPS, BUILTIN_ANIMS, PRESET_GROUPS, type AnimGroup, presetGroupsOf, type Animation } from '../../library/userLibCore';
import { saveAnimation, applyAnimation, savePreset, applyPreset, saveTemplate, insertTemplate, renameItem, deleteItem, type UserItemRow } from '../../library/userLib';

const useItems = (kind: UserItemRow['kind']) => useLive(() => db.userItems.where('kind').equals(kind).reverse().sortBy('createdAt'), [kind], [] as UserItemRow[]);
const audioTrack = (c: Clip) => c.track === 'voice' || c.track === 'music' || c.track === 'sfx';

/** Kachel: Antippen = anwenden; im Verwalten-Modus umbenennen/löschen */
function ItemTile({ it, onUse, manage, testid, anim }: { it: { id: string; name: string; icon?: string }; onUse: () => void; manage?: boolean; testid: string; anim?: Animation }) {
  return (
    <div className="relative">
      <button className="w-full min-h-[56px] rounded-xl bg-ink-700 active:bg-ink-500 text-xs px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center" onClick={onUse} data-testid={testid} title={it.name}>
        {anim ? <AnimPreview anim={anim} size={30} /> : it.icon && <span className="text-lg leading-none emoji-mono">{it.icon}</span>}
        <span className="line-clamp-2 break-words">{it.name}</span>
      </button>
      {manage && (
        <div className="absolute -top-1.5 -right-1.5 flex gap-1">
          <button className="w-7 h-7 rounded-full bg-ink-600 text-[11px]" aria-label="Umbenennen" onClick={() => { const n = prompt('Neuer Name', it.name); if (n !== null) renameItem(it.id, n); }}>✎</button>
          <button className="w-7 h-7 rounded-full bg-ink-600 text-[11px] text-hot" aria-label="Löschen" data-testid={`${testid}-del`} onClick={() => { if (confirm(`„${it.name}“ löschen?`)) deleteItem(it.id); }}>🗑</button>
        </div>
      )}
    </div>
  );
}

function Animations({ c, manage }: { c?: Clip; manage?: boolean }) {
  const mine = useItems('animation');
  const [form, setForm] = useState<'none' | 'save' | 'build'>('none');
  const [group, setGroup] = useState<AnimGroup | 'mine'>('in');
  const [name, setName] = useState('');
  const [mode, setMode] = useState<Animation['mode']>('start');
  const canSave = !!c && (c.keyframes?.length ?? 0) >= 2;
  const toggle = (f: 'save' | 'build') => setForm(form === f ? 'none' : f);
  const show = manage ? 'mine' : group;
  return (
    <Row label="Animationen" right={
      <div className="flex gap-1">
        <button className="opt !min-h-[30px] !text-xs" onClick={() => toggle('build')} data-testid="anim-build-open">✦ Erstellen</button>
        {c && <button className="opt !min-h-[30px] !text-xs" onClick={() => toggle('save')} data-testid="anim-save-open">＋ Aus Keyframes</button>}
      </div>}>
      {form === 'build' && <AnimBuilder onDone={() => { setForm('none'); setGroup('mine'); }} />}
      {form === 'save' && c && (
        <div className="rounded-xl bg-ink-900 p-2 flex flex-col gap-2" data-testid="anim-save-form">
          {!canSave ? <p className="text-[11px] text-slate-400">Setze zuerst unter <b>◆ Keyframes</b> mindestens zwei Keyframes – diese Bewegung kannst du dann hier speichern.</p> : (
            <>
              <input className="field" placeholder="Name, z. B. Rein von oben" value={name} onChange={(e) => setName(e.target.value)} data-testid="anim-name" />
              <Seg value={mode} onChange={setMode} options={[{ id: 'start', label: 'Am Anfang' }, { id: 'end', label: 'Am Ende' }, { id: 'stretch', label: 'Ganze Länge' }]} testid="anim-mode" />
              <p className="text-[11px] text-slate-500">„Am Anfang/Ende“ behält die Zeiten (für Intros/Outros), „Ganze Länge“ passt sich jedem Clip an. Gespeichert wird die Bewegung relativ – sie funktioniert auch an anderer Stelle und Größe.</p>
              <button className="btn-primary" onClick={async () => { if (await saveAnimation(c, name || 'Meine Animation', mode)) { setForm('none'); setName(''); setGroup('mine'); } }} data-testid="anim-save">Speichern</button>
            </>
          )}
        </div>
      )}
      {!manage && <Seg value={group} onChange={setGroup} options={[...ANIM_GROUPS, { id: 'mine' as const, label: `Meine (${mine.length})` }]} testid="anim-group" />}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
        {show === 'mine' && mine.map((it) => <ItemTile key={it.id} it={it} anim={it.data} manage={manage} onUse={() => applyAnimation(it.data, c, it.name)} testid="anim-mine" />)}
        {show !== 'mine' && BUILTIN_ANIMS.filter((b) => b.group === show).map((b) => <ItemTile key={b.id} it={{ id: b.id, name: b.label }} anim={b.anim} onUse={() => applyAnimation(b.anim, c, b.label)} testid={`anim-${b.id}`} />)}
      </div>
      {show === 'mine' && mine.length === 0 && <p className="text-[11px] text-slate-500">Noch keine eigenen Animationen. Tippe auf „✦ Erstellen“, um eine zu bauen.</p>}
      {!manage && <p className="text-[11px] text-slate-500">Antippen legt die Animation auf den Clip (bei Mehrfachauswahl auf alle). Rückgängig mit ↶.</p>}
    </Row>
  );
}

function Presets({ c, manage }: { c?: Clip; manage?: boolean }) {
  const mine = useItems('preset');
  const [form, setForm] = useState(false);
  const [name, setName] = useState('');
  const [groups, setGroups] = useState<string[]>([]);
  const open = () => { if (c) setGroups(presetGroupsOf(c)); setForm(!form); };
  return (
    <Row label="Presets (Einstellungen merken)" right={c && <button className="opt !min-h-[30px] !text-xs" onClick={open} data-testid="preset-save-open">＋ Als Preset speichern</button>}>
      {form && c && (
        <div className="rounded-xl bg-ink-900 p-2 flex flex-col gap-2" data-testid="preset-save-form">
          <div className="text-[11px] text-slate-400">Was soll gespeichert werden?</div>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_GROUPS.filter((g) => (g.id === 'text') === !!c.text || (g.id !== 'text' && !c.text && !audioTrack(c)) || (audioTrack(c) && (g.id === 'sound' || g.id === 'speed'))).map((g) => (
              <button key={g.id} className={groups.includes(g.id) ? 'opt-on !min-h-[36px] !text-xs' : 'opt !min-h-[36px] !text-xs'} data-testid={`pg-${g.id}`}
                onClick={() => setGroups(groups.includes(g.id) ? groups.filter((x) => x !== g.id) : [...groups, g.id])}>{g.label}</button>
            ))}
          </div>
          <input className="field" placeholder="Name, z. B. Mein Kino-Look" value={name} onChange={(e) => setName(e.target.value)} data-testid="preset-name" />
          <button className="btn-primary" onClick={async () => { if (await savePreset(c, name || 'Mein Preset', groups)) { setForm(false); setName(''); } }} data-testid="preset-save">Speichern</button>
        </div>
      )}
      {mine.length === 0 && !form && <p className="text-[11px] text-slate-500">Noch keine Presets. Stelle einen Clip ein (Farbe, Effekt, Übergang, Klang …) und speichere ihn hier – dann reicht künftig ein Tippen.</p>}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
        {mine.map((it) => <ItemTile key={it.id} it={{ ...it, icon: '⭐' }} manage={manage} onUse={() => applyPreset(it.data, c, it.name)} testid="preset-mine" />)}
      </div>
    </Row>
  );
}

function Templates({ manage }: { manage?: boolean }) {
  const mine = useItems('template');
  const multi = useProject((s) => s.selectedIds.length);
  const [name, setName] = useState('');
  return (
    <Row label="Meine Vorlagen (Sequenzen & Projekte)">
      <input className="field" placeholder="Name der Vorlage" value={name} onChange={(e) => setName(e.target.value)} data-testid="tpl-name" />
      <div className="grid grid-cols-2 gap-1.5">
        <button className="opt !text-xs" disabled={multi === 0} onClick={async () => { if (await saveTemplate(name || 'Meine Sequenz', false)) setName(''); }} data-testid="tpl-save-sel">⎘ Markierte Clips speichern{multi ? ` (${multi})` : ''}</button>
        <button className="opt !text-xs" onClick={async () => { if (await saveTemplate(name || 'Meine Projektvorlage', true)) setName(''); }} data-testid="tpl-save-all">▣ Ganzes Projekt speichern</button>
      </div>
      <p className="text-[11px] text-slate-500">Antippen fügt die Vorlage am Abspielkopf ein. Neue Projekte aus einer Vorlage: Startseite → Vorlagen → „Meine“.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {mine.map((it) => <ItemTile key={it.id} it={{ ...it, name: `${it.name} · ${it.data.clips?.length ?? 0} Clips`, icon: it.data.project ? '▣' : '⎘' }} manage={manage} onUse={() => insertTemplate(it.data, it.name)} testid="tpl-mine" />)}
      </div>
    </Row>
  );
}

/** Werkzeug „⭐ Meine“ eines Clips */
function ClipMine({ c }: { c: Clip }) {
  const pro = usePro((s) => s.pro);
  return (
    <>
      {!audioTrack(c) && c.track !== 'adjust' && <Animations c={c} />}
      <Presets c={c} />
      {pro && <Templates />}
    </>
  );
}

/** Übersicht „Meine Sachen“ (Bearbeiten → ⭐ Meine Sachen) – mit Verwalten */
export function MyLibrary() {
  const [tab, setTab] = useState<'anim' | 'preset' | 'tpl'>('tpl');
  const [manage, setManage] = useState(false);
  const clip = useProject((s) => s.project?.data.clips.find((c) => c.id === s.selectedId));
  return (
    <div className="flex flex-col gap-3 p-3 h-full overflow-y-auto scroll-thin" data-testid="my-library">
      <div className="flex gap-1.5 flex-wrap items-center">
        <Seg value={tab} onChange={setTab} options={[{ id: 'tpl', label: 'Vorlagen' }, { id: 'preset', label: 'Presets' }, { id: 'anim', label: 'Animationen' }]} testid="mine-tab" />
        <button className={manage ? 'opt-on !min-h-[36px] !text-xs ml-auto' : 'opt !min-h-[36px] !text-xs ml-auto'} onClick={() => setManage(!manage)} data-testid="mine-manage">✎ Verwalten</button>
      </div>
      {tab === 'tpl' && <Templates manage={manage} />}
      {tab === 'preset' && <Presets c={clip} manage={manage} />}
      {tab === 'anim' && <Animations c={clip && !audioTrack(clip) ? clip : undefined} manage={manage} />}
    </div>
  );
}

registerPanel('clip-presets', 'Meine Animationen & Presets', (c) => <ClipMine c={c} />);
registerClipTools(() => [{ id: 'clip-presets', icon: '⭐', label: 'Meine' }]);
