// Looks: eingebaute Grading-Looks (1 Tippen), eigene Looks speichern, als Datei weitergeben und importieren
import { useRef, useState } from 'react';
import type { Clip } from '../../types';
import { db } from '../../db/db';
import { useLive } from '../../hooks/useLive';
import { LOOKS, lookToFile, parseLookFile, pickColor } from '../../color/looks';
import { applyPreset, saveColorLook, deleteItem, type UserItemRow } from '../../library/userLib';
import { shareOrDownload } from '../../ui/share';
import { toast } from '../../store/uiStore';
import { Row } from '../inspector/controls';
import type { Preset } from '../../library/userLibCore';

const useLooks = () => useLive(async () => (await db.userItems.where('kind').equals('preset').reverse().sortBy('createdAt')).filter((r) => (r.data as Preset)?.groups?.includes('color')), [], [] as UserItemRow[]);

export default function LooksTab({ c }: { c: Clip }) {
  const mine = useLooks();
  const [name, setName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const use = (data: Partial<Clip>, label: string) => applyPreset({ groups: ['color'], data, duration: c.duration }, c, `Look „${label}“`);
  const importFiles = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      const r = parseLookFile(await f.text());
      if (typeof r === 'string') { toast(`${f.name}: ${r}`, 'error'); continue; }
      await saveColorLook(r.name, r.data);
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  return (
    <>
      <Row label="Fertige Looks (antippen = anwenden, Rückgängig möglich)">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5" data-testid="looks-builtin">
          {LOOKS.map((l) => (
            <button key={l.id} className="opt !justify-start !text-left !min-h-[52px] !py-1.5 gap-2" onClick={() => use(l.data, l.label)} data-testid={`look-${l.id}`} title={l.hint}>
              <span className="w-8 h-8 shrink-0 rounded-md ring-1 ring-ink-500" style={{ background: `linear-gradient(135deg, ${l.swatch[0]} 0 50%, ${l.swatch[1]} 50% 100%)` }} />
              <span className="flex flex-col min-w-0"><span className="text-xs truncate">{l.label}</span><span className="text-[10px] text-slate-500 truncate">{l.hint}</span></span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">Ein Look ersetzt die Farbeinstellungen dieses Clips (Grundlagen, Räder, Kurven, Farben). Danach kannst du alles in den anderen Reitern weiter anpassen.</p>
      </Row>

      <Row label="Meine Looks">
        <div className="flex gap-1.5">
          <input className="field flex-1 min-w-0 !py-1.5 !text-sm" placeholder="Name, z. B. Kreuzfahrt-Abend" value={name} onChange={(e) => setName(e.target.value)} data-testid="look-name" />
          <button className="opt !min-h-[36px] !text-xs" data-testid="look-save" onClick={async () => {
            const data = pickColor(c);
            if (!Object.keys(data).length) { toast('Dieser Clip hat noch keine Farbeinstellung', 'error'); return; }
            await saveColorLook(name || 'Mein Look', data); setName('');
          }}>＋ Speichern</button>
        </div>
        <div className="flex flex-col gap-1">
          {mine.map((it) => (
            <div key={it.id} className="flex items-center gap-1.5">
              <button className="opt flex-1 !justify-start !min-h-[36px] !text-xs" onClick={() => use((it.data as Preset).data, it.name)} data-testid="look-mine">⭐ {it.name}</button>
              <button className="opt !min-h-[36px] !text-xs" title="Als Datei sichern/teilen" data-testid="look-export"
                onClick={() => shareOrDownload(new File([lookToFile(it.name, (it.data as Preset).data)], `${it.name.replace(/[^\wäöüÄÖÜß -]/g, '').trim() || 'Look'}.easycut-look.json`, { type: 'application/json' }))}>⤓</button>
              <button className="opt !min-h-[36px] !text-xs" title="Löschen" data-testid="look-del" onClick={() => { if (confirm(`Look „${it.name}“ löschen?`)) deleteItem(it.id); }}>🗑</button>
            </div>
          ))}
          {mine.length === 0 && <p className="text-[11px] text-slate-500">Noch keine eigenen Looks. Stelle die Farbe ein und tippe „Speichern“ – dann reicht künftig ein Tippen.</p>}
        </div>
        <button className="opt !min-h-[36px] !text-xs self-start" onClick={() => fileRef.current?.click()} data-testid="look-import">⤒ Look-Datei importieren</button>
        <input ref={fileRef} type="file" accept=".json,application/json" multiple hidden onChange={(e) => importFiles(e.target.files)} data-testid="look-import-input" />
        <p className="text-[11px] text-slate-500">Looks werden als kleine Datei (.easycut-look.json) gesichert – z. B. per AirDrop auf dein anderes Gerät und dort importieren.</p>
      </Row>
    </>
  );
}
