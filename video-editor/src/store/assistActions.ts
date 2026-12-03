// KI-Assistent: prüft das Projekt und schlägt konkrete, umkehrbare Verbesserungen vor (offline, regelbasiert)
import type { Clip, ProjectData } from '../types';
import { useProject, projectDuration } from './projectStore';
import { getAsset, loadAssets, putAsset } from '../engine/assets';
import { removeSilence, autoColorClip, splitScenes } from './aiActions';
import { measureLoudness, normalizeLoudness } from '../audio/mixActions';
import { pickMusic } from './directorActions';
import { musicClip, titleClip } from '../ai/director';
import { packMainTrack } from '../timeline/logic';
import { speechSegments } from '../library/ai/analysis';
import { monoSamples } from '../library/ai/sources';
import { setFormat } from '../components/editor/FormatMenu';
import { voiceRanges } from '../engine/audio';
import { missingMedia } from '../library/projectCheck';

export interface Suggestion { id: string; title: string; detail: string; apply: () => Promise<string> }

const proj = () => useProject.getState();
const cur = () => proj().project!.data;
const clipById = (id: string) => cur().clips.find((c) => c.id === id);

/** Lücken in der Hauptspur (in Sekunden) */
export function gaps(d: ProjectData): number {
  const v = d.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
  let t = 0, g = 0;
  for (const c of v) { if (c.start - t > 0.05) g += c.start - t; t = Math.max(t, c.start + c.duration); }
  return g;
}

export async function analyzeProject(onP?: (p: number, label: string) => void): Promise<Suggestion[]> {
  const d = cur();
  const out: Suggestion[] = [];
  const dur = projectDuration(d);
  await loadAssets(d.clips.map((c) => c.assetId).filter(Boolean) as string[]);
  if (!d.clips.length) return out;

  // 0) Fehlende Medien (würden im Export schwarz/stumm bleiben)
  const miss = await missingMedia(d).catch(() => []);
  if (miss.length) out.push({ id: 'missing', title: `${miss.length} Medium/Medien fehlen`, detail: `${miss.slice(0, 3).map((m) => m.title).join(', ')}${miss.length > 3 ? ' …' : ''} – diese Clips bleiben schwarz/stumm. Entfernen, oder Datei im Data Center erneut importieren und im Clip „Ersetzen“.`, apply: async () => { const ids = new Set(miss.map((m) => m.assetId)); proj().commit((x) => { x.clips = x.clips.filter((c) => !c.assetId || !ids.has(c.assetId)); }); return `${miss.reduce((t, m) => t + m.clips, 0)} Clips ohne Datei entfernt`; } });

  // 1) Format für TikTok/Reels
  if (d.width > d.height) out.push({ id: 'format', title: 'Hochformat 9:16 für TikTok', detail: `Das Projekt ist ${d.width}×${d.height} (quer). TikTok/Reels zeigen Hochformat bildschirmfüllend.`, apply: async () => { setFormat(1080, 1920); return 'Auf 9:16 umgestellt'; } });

  // 2) Lücken
  const g = gaps(d);
  if (g > 0.2) out.push({ id: 'gaps', title: 'Schwarze Lücken schließen', detail: `In der Hauptspur sind ${g.toFixed(1)} s Lücke (schwarzes Bild).`, apply: async () => { proj().commit((x) => packMainTrack(x)); return 'Lücken geschlossen'; } });

  // 3) Lange Pausen im Voiceover
  const voice = d.clips.filter((c) => c.track === 'voice' && c.assetId);
  for (let i = 0; i < voice.length; i++) {
    const c = voice[i], a = getAsset(c.assetId);
    if (!a) continue;
    onP?.(0.1 + (0.5 * i) / voice.length, `Sprache wird geprüft (${i + 1}/${voice.length}) …`);
    try {
      const { x, sr } = await monoSamples(a);
      const segs = speechSegments(x, sr, { minSilence: 0.7 });
      const from = c.inPoint, to = c.inPoint + c.duration * c.speed;
      const inside = segs.map(([s, e]) => [Math.max(s, from), Math.min(e, to)]).filter(([s, e]) => e > s);
      const speech = inside.reduce((t, [s, e]) => t + e - s, 0);
      const pause = (to - from - speech) / c.speed;
      if (inside.length && pause > 1.2) out.push({ id: 'silence-' + c.id, title: `Pausen kürzen: ${a.title}`, detail: `${pause.toFixed(1)} s Stille (Pausen über 0,7 s) im Voiceover.`, apply: async () => { const y = clipById(c.id); if (!y) return 'Clip nicht mehr da'; const r = await removeSilence(y, { minSilence: 0.7 }); return `${r.toFixed(1)} s Stille entfernt`; } });
    } catch { /* Ton nicht lesbar → kein Vorschlag */ }
  }

  // 4) Farbe
  const flat = d.clips.filter((c) => (c.track === 'video' || c.track === 'overlay') && c.assetId && !c.adjust && getAsset(c.assetId)?.kind !== 'audio');
  if (flat.length) out.push({ id: 'color', title: `Farbe automatisch verbessern (${flat.length} Clips)`, detail: 'Helligkeit, Kontrast und Weißabgleich je Clip angleichen. Jeder Clip bleibt einzeln änderbar.', apply: async () => { let n = 0; for (const c of flat) { const y = clipById(c.id); if (y && !y.adjust) { await autoColorClip(y).then(() => n++).catch(() => {}); } } return `${n} Clips farbkorrigiert`; } });

  // 5) Lange Einstellungen
  const long = d.clips.filter((c) => c.track === 'video' && c.assetId && getAsset(c.assetId)?.kind === 'video' && c.duration > 10);
  if (long.length) out.push({ id: 'scenes', title: `Lange Clips an Szenenwechseln teilen (${long.length})`, detail: `Clips über 10 s wirken auf TikTok schnell langatmig. Geteilt kannst du langweilige Stellen leicht löschen.`, apply: async () => { let n = 0; for (const c of long) { const y = clipById(c.id); if (y) n += await splitScenes(y, 0.5).catch(() => 0); } return n ? `${n} Schnitte gesetzt` : 'Keine klaren Szenenwechsel gefunden'; } });

  // 5b) Harte Schnitte → sanfte Übergänge
  const vids = d.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
  const hard = vids.slice(1).filter((c) => !c.transitionIn && c.duration > 1);
  if (hard.length >= 2) out.push({ id: 'trans', title: `Übergänge an ${hard.length} harten Schnitten`, detail: 'Kurze Überblendung (0,4 s) zwischen den Clips. Einzeln änderbar oder entfernbar.', apply: async () => { const ids = new Set(hard.map((c) => c.id)); proj().commit((x) => { for (const c of x.clips) if (ids.has(c.id) && !c.transitionIn) c.transitionIn = { type: 'crossfade', duration: 0.4, ease: 'smooth' }; }); return `${hard.length} Übergänge gesetzt`; } });

  // 6) Musik
  if (!d.clips.some((c) => c.track === 'music') && dur > 4) out.push({ id: 'music', title: 'Hintergrundmusik hinzufügen', detail: voice.length ? 'Passende Musik aus deiner Bibliothek, automatisch leiser unter dem Voiceover.' : 'Passende Musik aus deiner Bibliothek, auf Videolänge.', apply: async () => {
    const x = cur(), len = projectDuration(x);
    const m = await pickMusic('auto', 'ruhig', len, Date.now() % 997);
    if (!m) return 'Keine Musik in der Bibliothek – im Data Center erzeugen oder importieren';
    putAsset(m);
    const mc = musicClip(m.id, m.duration ?? len, len, voiceRanges(x), x.clips.some((c) => c.track === 'voice'));
    proj().commit((y) => { y.clips.push(mc); });
    return `Musik „${m.title}“ hinzugefügt`;
  } });

  // 7) Einstieg (Hook)
  if (!d.clips.some((c) => c.text && c.start < 2.5) && dur > 3) out.push({ id: 'hook', title: 'Titel in den ersten Sekunden', detail: 'In den ersten 2 Sekunden steht kein Text. Ein kurzer Titel hält Zuschauer länger.', apply: async () => { const t = titleClip(proj().project!.name, 'dynamisch'); proj().commit((y) => { y.clips.push(t); }); return 'Titel eingefügt – Text antippen zum Ändern'; } });

  // 8) Lautheit
  if (d.clips.some((c) => c.assetId && getAsset(c.assetId)?.kind !== 'image')) {
    onP?.(0.8, 'Lautstärke wird gemessen …');
    try {
      const { lufs } = await measureLoudness(d);
      if (Number.isFinite(lufs) && Math.abs(lufs + 14) > 3) out.push({ id: 'loud', title: `Lautstärke angleichen (jetzt ${lufs.toFixed(0)} LUFS)`, detail: lufs < -14 ? 'Das Video ist leiser als die meisten TikToks (−14 LUFS).' : 'Das Video ist lauter als üblich und könnte verzerren.', apply: async () => { const r = await normalizeLoudness(-14); return `Lautheit ${r.before.toFixed(0)} → ${r.after.toFixed(0)} LUFS`; } });
    } catch { /* ohne Ton */ }
  }

  // 9) Untertitel
  if (voice.length && !d.clips.some((c) => c.autoSub)) out.push({ id: 'subs', title: 'Untertitel erstellen', detail: 'Viele schauen ohne Ton. Öffnet das Untertitel-Werkzeug (Spracherkennung offline, Modell einmal laden).', apply: async () => { const { useUI } = await import('./uiStore'); useUI.getState().setModal('subtitles'); return ''; } });

  onP?.(1, 'Fertig');
  return out;
}

export type { Clip };
