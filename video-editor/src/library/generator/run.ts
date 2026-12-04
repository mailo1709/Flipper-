// Generator: erzeugt Übergänge, Hintergründe und Looks direkt auf dem Gerät – ohne Internet.
// Fortsetzbar (schon vorhandene Einträge werden übersprungen), abbrechbar, mit Fortschritt.
import { create } from 'zustand';
import { db } from '../../db/db';
import { writeFile } from '../../storage/files';
import { saveAssets } from '../assetStore';
import { maskSpecs, renderMask } from './masks';
import { bgSpecs, renderBackground } from './backgrounds';
import { lookSpecs, lookFn } from './looks';
import { toCube, addLuts, useLuts, type LutInfo } from '../lut';
import type { Asset } from '../../types';
import { sfxSpecs, renderSfx } from './sfx';
import { musicSpecs, renderMusic } from './music';
import { stickerSpecs, drawSticker, STICKER_SIZE } from './stickers';
import { loopSpecs, makeLoopPainter, LOOP_W, LOOP_H, LOOP_SEC } from './loops';
import { encodeAudio, encodeLoop } from './encode';
import { peaksOf, SR } from './synth';

export type GenPackId = 'gen-masks' | 'gen-backgrounds' | 'gen-looks' | 'gen-sfx' | 'gen-music' | 'gen-stickers' | 'gen-loops';
export const GEN_PACKS: { id: GenPackId; label: string; icon: string; desc: string; total: () => number; avgMB: number }[] = [
  { id: 'gen-masks', label: 'Übergänge (Masken)', icon: '⧉', desc: 'Wisch, Formen, Uhr, Jalousie, Kacheln, Tinte, Brand, Spirale, Wellen, Waben …', total: () => maskSpecs().length, avgMB: 0.35 },
  { id: 'gen-backgrounds', label: 'Hintergründe & Texturen', icon: '🎨', desc: 'Verläufe in 40 Farbwelten, Bokeh, Lichtstrahlen, Lichtlecks, Papier, Beton, Marmor, Holz …', total: () => bgSpecs().length, avgMB: 0.45 },
  { id: 'gen-sfx', label: 'Soundeffekte', icon: '🔊', desc: 'Whoosh, Hits, Riser, Bass-Drops, Klicks, Pops, Benachrichtigungen, Gaming, Comedy, Glitch, Horror, Meer, Wind, Regen, Schiffsmotor, Plattenkratzer, Ka-ching, Glitzer, Tröte, Applaus, Meme-Boom, Enthüllung …', total: () => sfxSpecs().length, avgMB: 0.12 },
  { id: 'gen-music', label: 'Hintergrundmusik', icon: '🎵', desc: '35 Songs in 7 Stimmungen: Lo-Fi, Fröhlich, Episch, Spannend, Traurig, Horror, Elektronisch', total: () => musicSpecs().length, avgMB: 1.2 },
  { id: 'gen-stickers', label: 'Sticker & Grafiken', icon: '⭐', desc: 'Pfeile, Sprechblasen, Schilder (NEU, LIVE, TEIL 1 …), Markierungen, Formen, Gesichter, Reise-Symbole, Abonnieren/Folgen', total: () => stickerSpecs().length, avgMB: 0.05 },
  { id: 'gen-loops', label: 'Bewegte Overlays & Video-Hintergründe', icon: '✨', desc: 'Schnee, Regen, Funkeln, Bokeh, Lichtschein, Lichtstrahlen, Nebel, Staub, Glühwürmchen, Filmbrand, Asche, Alter Film, Konfetti, Herzen, Glut, Glitch, VHS · Verläufe, Weltraum, Lichttunnel, Meer …', total: () => loopSpecs().length, avgMB: 2.2 },
  { id: 'gen-looks', label: 'Looks (LUT-Paket)', icon: '🎞', desc: '12 Looks × Wärme × Kontrast × Sättigung als .cube-Dateien', total: () => lookSpecs().length, avgMB: 0.86 },
];

interface GenState { running: GenPackId | null; done: number; total: number; label: string; error?: string }
export const useGen = create<GenState>(() => ({ running: null, done: 0, total: 0, label: '' }));
let abort: AbortController | null = null;
export function stopGenerator() { abort?.abort(); }

const tick = () => new Promise((r) => setTimeout(r, 0));
const MASK = 1024, BG_W = 540, BG_H = 960, OUT_W = 1080, OUT_H = 1920;

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht gespeichert werden'))), type, q));

async function thumbOf(src: HTMLCanvasElement, w: number, h: number) {
  const t = canvas(w, h);
  t.getContext('2d')!.drawImage(src, 0, 0, w, h);
  return toBlob(t, 'image/jpeg', 0.75);
}

async function packRow(id: GenPackId, label: string) {
  const assets = await db.assets.where('pack').equals(id).toArray();
  const bytes = assets.reduce((n, a) => n + (a.size ?? 0), 0);
  await db.packs.put({ id, name: label, importedAt: Date.now(), count: assets.length, bytes, source: 'generator' });
}

/** Erzeugt bis zu `limit` Einträge eines Pakets (Standard: alle) */
export async function runGenerator(id: GenPackId, limit = Infinity): Promise<number> {
  if (useGen.getState().running) throw new Error('Läuft schon');
  abort = new AbortController();
  const sig = abort.signal;
  const def = GEN_PACKS.find((p) => p.id === id)!;
  let made = 0;
  try {
    if (id === 'gen-looks') {
      const specs = lookSpecs().slice(0, limit);
      const have = new Set(useLuts.getState().list.map((l) => l.id));
      const todo = specs.filter((s) => !have.has(s.id));
      useGen.setState({ running: id, done: specs.length - todo.length, total: specs.length, label: def.label, error: undefined });
      let batch: LutInfo[] = [];
      for (const s of todo) {
        if (sig.aborted) break;
        const path = `luts/${s.id}.cube`;
        await writeFile(path, new Blob([toCube(lookFn(s), s.name)], { type: 'text/plain' }));
        batch.push({ id: s.id, name: s.name, builtin: false, path, group: s.group, pack: id });
        made++;
        if (batch.length >= 20) { await addLuts(batch); batch = []; }
        useGen.setState((st) => ({ done: st.done + 1 }));
        await tick();
      }
      if (batch.length) await addLuts(batch);
      const n = useLuts.getState().list.filter((l) => l.pack === id).length;
      await db.packs.put({ id, name: def.label, importedAt: Date.now(), count: n, bytes: Math.round(n * def.avgMB * 1024 * 1024), source: 'generator' });
      return made;
    }
    if (id === 'gen-sfx' || id === 'gen-music' || id === 'gen-stickers' || id === 'gen-loops') {
      const specs: { id: string; name: string }[] = (id === 'gen-sfx' ? sfxSpecs() : id === 'gen-music' ? musicSpecs() : id === 'gen-stickers' ? stickerSpecs() : loopSpecs()).slice(0, limit);
      const existing = new Set((await db.assets.bulkGet(specs.map((s) => s.id))).filter(Boolean).map((a) => a!.id));
      const todo = specs.filter((s) => !existing.has(s.id));
      useGen.setState({ running: id, done: specs.length - todo.length, total: specs.length, label: def.label, error: undefined });
      const base = { favorite: 0, pack: id, source: 'easyCut-Generator', license: 'Eigene Erzeugung (frei nutzbar)', search: '' } as const;
      const stk = id === 'gen-stickers' ? canvas(STICKER_SIZE, STICKER_SIZE) : null;
      let rows: Asset[] = [];
      for (const sp of todo) {
        if (sig.aborted) break;
        let row: Asset;
        if (id === 'gen-sfx' || id === 'gen-music') {
          const audio = id === 'gen-sfx' ? renderSfx(sp as any) : renderMusic(sp as any);
          const { blob, ext } = await encodeAudio(audio);
          const path = `media/${id}/${sp.id}${ext}`;
          await writeFile(path, blob);
          const x = sp as any;
          row = { ...base, id: sp.id, kind: 'audio', category: id === 'gen-sfx' ? 'sfx' : 'music', sub: id === 'gen-sfx' ? x.sub : x.mood, title: sp.name, tags: x.tags, path, duration: audio.L.length / SR, peaks: peaksOf(audio), bpm: x.bpm, size: blob.size, createdAt: Date.now() } as Asset;
        } else if (id === 'gen-stickers') {
          const g2 = stk!.getContext('2d')!;
          try { await drawSticker(g2, sp as any); } catch (e) { console.warn('Sticker übersprungen', sp.id, e); useGen.setState((st) => ({ done: st.done + 1 })); continue; }
          const blob = await toBlob(stk!, 'image/png');
          const thumb = await (async () => { const t = canvas(160, 160); const tg = t.getContext('2d')!; tg.fillStyle = '#1b1b1f'; tg.fillRect(0, 0, 160, 160); tg.drawImage(stk!, 0, 0, 160, 160); return toBlob(t, 'image/jpeg', 0.8); })();
          const path = `media/${id}/${sp.id}.png`, thumbPath = `thumbs/${id}/${sp.id}.jpg`;
          await writeFile(path, blob); await writeFile(thumbPath, thumb);
          row = { ...base, id: sp.id, kind: 'image', category: 'image', sub: 'sticker', title: sp.name, tags: [...(sp as any).tags, (sp as any).group.toLowerCase(), 'generiert'], path, thumbPath, width: STICKER_SIZE, height: STICKER_SIZE, size: blob.size, createdAt: Date.now() } as Asset;
        } else {
          const lp = sp as ReturnType<typeof loopSpecs>[number];
          const { blob, thumb } = await encodeLoop(makeLoopPainter(lp), sig);
          const path = `media/${id}/${sp.id}.mp4`, thumbPath = `thumbs/${id}/${sp.id}.jpg`;
          await writeFile(path, blob); await writeFile(thumbPath, thumb);
          row = { ...base, id: sp.id, kind: 'video', category: lp.kind === 'overlay' ? 'overlay' : 'video', sub: lp.kind === 'overlay' ? 'animiert' : 'hintergrund', title: sp.name, tags: lp.tags, path, thumbPath, width: LOOP_W, height: LOOP_H, duration: LOOP_SEC, size: blob.size, createdAt: Date.now() } as Asset;
        }
        rows.push(row);
        made++;
        if (rows.length >= (id === 'gen-loops' || id === 'gen-music' ? 1 : 10)) { await saveAssets(rows); rows = []; }
        useGen.setState((st) => ({ done: st.done + 1 }));
        await tick();
      }
      if (rows.length) await saveAssets(rows);
      await packRow(id, def.label);
      return made;
    }
    const specs = (id === 'gen-masks' ? maskSpecs() : bgSpecs()).slice(0, limit);
    const existing = new Set((await db.assets.bulkGet(specs.map((s) => s.id))).filter(Boolean).map((a) => a!.id));
    const todo = specs.filter((s) => !existing.has(s.id));
    useGen.setState({ running: id, done: specs.length - todo.length, total: specs.length, label: def.label, error: undefined });
    const work = canvas(1, 1);
    const g = work.getContext('2d', { willReadFrequently: true })!;
    let rows: Asset[] = [];
    for (const s of todo) {
      if (sig.aborted) break;
      let blob: Blob, thumb: Blob, w: number, h: number, ext: string, category: Asset['category'], sub: string;
      if (id === 'gen-masks') {
        const spec = s as ReturnType<typeof maskSpecs>[number];
        const gray = renderMask(spec, MASK);
        work.width = MASK; work.height = MASK;
        const img = g.createImageData(MASK, MASK);
        for (let k = 0; k < gray.length; k++) { const v = gray[k]; img.data[k * 4] = v; img.data[k * 4 + 1] = v; img.data[k * 4 + 2] = v; img.data[k * 4 + 3] = 255; }
        g.putImageData(img, 0, 0);
        blob = await toBlob(work, 'image/png');
        thumb = await thumbOf(work, 160, 160);
        w = h = MASK; ext = '.png'; category = 'transition'; sub = spec.family;
      } else {
        const spec = s as ReturnType<typeof bgSpecs>[number];
        const px = renderBackground(spec, BG_W, BG_H);
        work.width = BG_W; work.height = BG_H;
        g.putImageData(new ImageData(px, BG_W, BG_H), 0, 0);
        const big = canvas(OUT_W, OUT_H);
        const bg = big.getContext('2d')!;
        bg.imageSmoothingQuality = 'high';
        bg.drawImage(work, 0, 0, OUT_W, OUT_H);
        blob = await toBlob(big, 'image/jpeg', 0.9);
        thumb = await thumbOf(big, 180, 320);
        w = OUT_W; h = OUT_H; ext = '.jpg'; category = 'image'; sub = spec.sub;
      }
      const path = `media/${id}/${s.id}${ext}`, thumbPath = `thumbs/${id}/${s.id}.jpg`;
      await writeFile(path, blob);
      await writeFile(thumbPath, thumb);
      rows.push({ id: s.id, kind: 'image', category, sub, title: s.name, tags: ['generiert', s.family], search: '', path, thumbPath, width: w, height: h, favorite: 0, pack: id, size: blob.size, source: 'easyCut-Generator', license: 'Eigene Erzeugung (frei nutzbar)', createdAt: Date.now() });
      made++;
      if (rows.length >= 25) { await saveAssets(rows); rows = []; }
      useGen.setState((st) => ({ done: st.done + 1 }));
      await tick();
    }
    if (rows.length) await saveAssets(rows);
    await packRow(id, def.label);
    return made;
  } catch (e: any) {
    useGen.setState({ error: String(e?.message || e) });
    throw e;
  } finally {
    useGen.setState({ running: null });
    abort = null;
  }
}
