// Bewegte Vorschaubilder für Übergänge (wie bei CapCut): einmal klein vorberechnet → Bildstreifen,
// den die Kachel per CSS abspielt. Ein einziger WebGL-Renderer für alle Kacheln.
import { create } from 'zustand';
import { Renderer } from './renderer';
import { sampleA, sampleB } from '../components/home/sample';

export const PREVIEW_W = 72, PREVIEW_H = 96, PREVIEW_FRAMES = 16;

interface PreviewState { urls: Record<string, string>; set(id: string, url: string): void }
export const useTransitionPreviews = create<PreviewState>((set) => ({ urls: {}, set: (id, url) => set((s) => ({ urls: { ...s.urls, [id]: url } })) }));

/** Fortschritt je Bild: kurz stehen, Übergang, kurz stehen */
export function previewProgress(i: number, n = PREVIEW_FRAMES) {
  const hold = 2, run = n - hold * 2;
  if (i < hold) return 0;
  if (i >= n - hold) return 1;
  return (i - hold + 1) / (run + 1);
}

let renderer: Renderer | null = null;
let glCanvas: HTMLCanvasElement | null = null;
const queue: string[] = [];
const queued = new Set<string>();
let busy = false;

function ensureRenderer() {
  if (renderer) return renderer;
  glCanvas = document.createElement('canvas');
  glCanvas.width = PREVIEW_W; glCanvas.height = PREVIEW_H;
  renderer = new Renderer(glCanvas, PREVIEW_W, PREVIEW_H, true);
  return renderer;
}

async function renderStrip(type: string): Promise<string> {
  const r = ensureRenderer();
  const strip = document.createElement('canvas');
  strip.width = PREVIEW_W * PREVIEW_FRAMES; strip.height = PREVIEW_H;
  const g = strip.getContext('2d')!;
  for (let i = 0; i < PREVIEW_FRAMES; i++) {
    r.previewSample(sampleA(), { transition: type, b: sampleB(), p: previewProgress(i), time: i / 12 });
    g.drawImage(glCanvas!, i * PREVIEW_W, 0);
  }
  const blob = await new Promise<Blob | null>((res) => strip.toBlob(res, 'image/webp', 0.8));
  return blob ? URL.createObjectURL(blob) : strip.toDataURL('image/png');
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    while (queue.length) {
      const id = queue.shift()!;
      try { useTransitionPreviews.getState().set(id, await renderStrip(id)); } catch { /* ohne Vorschau weiter */ }
      await new Promise((res) => setTimeout(res, 0)); // Oberfläche nicht blockieren
    }
  } finally { busy = false; }
}

/** Vorschau anfordern (wird im Hintergrund berechnet und zwischengespeichert) */
export function requestTransitionPreview(type: string) {
  if (useTransitionPreviews.getState().urls[type] || queued.has(type)) return;
  queued.add(type);
  queue.push(type);
  void pump();
}
