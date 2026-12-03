import type { ProjectData, Clip } from '../types';
import { loadBuffers, scheduleAudio } from '../engine/audio';
import { loadAssets } from '../engine/assets';
import { chunksToWords, groupWords, type Card } from './build';
import { baseClip } from '../store/actions';
import { defaultText, TEXT_PRESETS } from '../engine/text';
import type { TextStyle } from '../types';

/** Voiceover-Spur (oder alle Tonspuren) als 16-kHz-Mono rendern */
export async function renderSpeech(d: ProjectData, onlyVoice: boolean): Promise<{ audio: Float32Array; duration: number }> {
  const clips = d.clips.filter((c) => (onlyVoice ? c.track === 'voice' : c.track !== 'music'));
  const end = Math.max(0, ...clips.map((c) => c.start + c.duration));
  if (!end) throw new Error(onlyVoice ? 'Kein Voiceover im Projekt – zuerst aufnehmen.' : 'Kein Ton im Projekt.');
  const data: ProjectData = { ...d, clips, ducking: { ...d.ducking, enabled: false }, masterVolume: 1 };
  await loadAssets(clips.map((c) => c.assetId));
  const buffers = await loadBuffers(data);
  const OAC = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  const ctx: OfflineAudioContext = new OAC(1, Math.ceil(end * 16000), 16000);
  scheduleAudio(ctx, data, buffers, 0, 0, ctx.destination, { noMix: true });
  const out = await ctx.startRendering();
  return { audio: out.getChannelData(0), duration: end };
}

let worker: Worker | null = null;
export function transcribe(audio: Float32Array, language: string, onStatus: (s: string) => void): Promise<{ text: string; chunks: any[]; level: string }> {
  worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((res, rej) => {
    worker!.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'status') onStatus(m.text);
      else if (m.type === 'done') res(m);
      else if (m.type === 'error') rej(new Error(m.error));
    };
    worker!.onerror = (e) => rej(new Error(e.message || 'Whisper-Worker-Fehler'));
    worker!.postMessage({ audio, language }, [audio.buffer]);
  });
}

/** Karten → Text-Clips (ersetzt frühere automatische Untertitel) */
export function cardsToClips(cards: Card[], preset: string): Clip[] {
  const p = TEXT_PRESETS.find((x) => x.label === preset)?.style ?? TEXT_PRESETS.find((x) => x.label === 'Karaoke-Untertitel')!.style;
  return cards.map((card) => {
    const content = card.words.map((w) => w.w).join(' ');
    const text: TextStyle = {
      ...defaultText('subtitle'), ...p, content,
      highlightColor: (p as Partial<TextStyle>).highlightColor ?? '#facc15',
      words: card.words.map((w) => ({ w: w.w, s: +(w.s - card.start).toFixed(3), e: +(w.e - card.start).toFixed(3) })),
    };
    const c = baseClip('text', card.start, Math.max(0.4, card.end - card.start), { text, volume: 0 });
    c.autoSub = true;
    return c;
  });
}

export function buildCards(chunks: any[], level: string) {
  return groupWords(chunksToWords(chunks, level));
}
