// Wiedergabe-Steuerung: Master-Uhr ist der AudioContext
import { useProject, projectDuration } from '../store/projectStore';
import { getAudioContext, unlockAudio } from './audioContext';
import { loadBuffers, scheduleAudio, type AudioGraph } from './audio';
import { loadAssets } from './assets';
import { onMediaReady, gcVideos, pauseAllVideos } from './media';
import type { Renderer } from './renderer';
import type { Clip, ProjectData } from '../types';

let renderer: Renderer | null = null;
let graph: AudioGraph | null = null;
let raf = 0;
let t0 = 0;
let ctxStart = 0;
let lastData: unknown = null;
let stillPending = false;
let skipTrack: Clip['track'] | undefined;

export function attachRenderer(r: Renderer | null) {
  renderer = r;
  requestStill();
}

export function currentRenderer() { return renderer; }

/** Vorschau-Zeit beim Überfahren mit dem Pencil (Skimming), sonst null = Abspielkopf */
let skimTime: number | null = null;
/** Pencil schwebt über der Timeline: Bild an dieser Stelle zeigen, ohne den Abspielkopf zu bewegen */
export function skimAt(t: number | null) {
  if (skimTime === t) return;
  skimTime = t;
  requestStill();
}

/** Standbild neu zeichnen (beim Scrubben, nach Änderungen) */
export function requestStill() {
  if (stillPending) return;
  stillPending = true;
  requestAnimationFrame(() => {
    stillPending = false;
    const { project, time, playing } = useProject.getState();
    if (!renderer || !project || playing) return;
    const t = skimTime ?? time;
    renderer.syncVideos(project.data, t, 'still');
    renderer.render(project.data, t);
  });
}

onMediaReady(() => requestStill());

// Auf Änderungen reagieren
/** Projekt ohne Mischpult-Regler – ändert sich nur das Mischpult, wird der Ton nicht neu gestartet */
function withoutMix(d: ProjectData): string {
  const tracks = Object.fromEntries(Object.entries(d.tracks ?? {}).map(([k, v]) => { const { gain: _g, pan: _p, ...rest } = v; return [k, rest]; }));
  return JSON.stringify({ ...d, tracks, masterVolume: 0 });
}
let lastMixFree = '';

/** Pegel des laufenden Tons (nur während der Wiedergabe) */
export function audioMeters() { return graph?.meters ?? null; }

useProject.subscribe((s, prev) => {
  if (!s.project) return;
  if (s.project.data !== prev.project?.data) {
    loadAssets(s.project.data.clips.flatMap((c) => [c.assetId, c.transitionIn?.mask])).then(() => requestStill());
    gcVideos(new Set(s.project.data.clips.map((c) => c.id)));
    renderer?.gc(s.project.data);
    if (s.playing && lastData !== s.project.data) {
      const key = withoutMix(s.project.data);
      if (graph && key === lastMixFree) { lastData = s.project.data; graph.update(s.project.data); }
      else restartAudio();
    }
  }
  if (!s.playing && (s.time !== prev.time || s.project.data !== prev.project?.data)) requestStill();
});

async function restartAudio() {
  const { project } = useProject.getState();
  if (!project) return;
  lastData = project.data;
  const ctx = getAudioContext();
  const now = currentTime();
  graph?.stop();
  const buffers = await loadBuffers(project.data);
  if (!useProject.getState().playing) return;
  t0 = now;
  ctxStart = ctx.currentTime + 0.03;
  lastMixFree = withoutMix(project.data);
  graph = scheduleAudio(ctx, project.data, buffers, t0, ctxStart, ctx.destination, { skipTrack, meters: true });
}

export function currentTime() {
  const { playing, time } = useProject.getState();
  if (!playing) return time;
  return t0 + Math.max(0, getAudioContext().currentTime - ctxStart);
}

export async function play(opts: { skipTrack?: Clip['track']; from?: number } = {}) {
  const st = useProject.getState();
  if (!st.project || st.playing) return;
  unlockAudio();
  skipTrack = opts.skipTrack;
  const ctx = getAudioContext();
  if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  const dur = projectDuration(st.project.data);
  let from = opts.from ?? st.time;
  if (from >= dur - 0.05 && !opts.skipTrack) from = 0; // bei Aufnahme auch am Ende weiter
  await loadAssets(st.project.data.clips.flatMap((c) => [c.assetId, c.transitionIn?.mask]));
  const buffers = await loadBuffers(st.project.data);
  lastData = st.project.data;
  t0 = from;
  ctxStart = ctx.currentTime + 0.06;
  lastMixFree = withoutMix(st.project.data);
  graph = scheduleAudio(ctx, st.project.data, buffers, t0, ctxStart, ctx.destination, { skipTrack, meters: true });
  useProject.setState({ playing: true, time: from });
  const loop = () => {
    const s = useProject.getState();
    if (!s.playing || !s.project) return;
    const t = currentTime();
    const end = projectDuration(s.project.data);
    if (t >= end && !opts.skipTrack) {
      pause();
      useProject.setState({ time: end });
      return;
    }
    if (renderer) {
      renderer.syncVideos(s.project.data, t, 'play');
      renderer.render(s.project.data, t);
    }
    useProject.setState({ time: t });
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}

export function pause() {
  const st = useProject.getState();
  cancelAnimationFrame(raf);
  graph?.stop();
  graph = null;
  pauseAllVideos();
  if (st.playing) useProject.setState({ playing: false, time: currentTime() });
  skipTrack = undefined;
  requestStill();
}

export function togglePlay() {
  useProject.getState().playing ? pause() : play();
}

export function seek(t: number) {
  const st = useProject.getState();
  if (st.playing) {
    pause();
    useProject.setState({ time: Math.max(0, t) });
    play();
  } else useProject.setState({ time: Math.max(0, t) });
}
