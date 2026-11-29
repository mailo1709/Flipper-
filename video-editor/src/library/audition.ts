// Vorhören in der Mediathek (ein gemeinsames Audio-Element)
import { useEffect, useState } from 'react';
import type { Asset } from '../types';
import { fileUrl } from '../storage/files';

let el: HTMLAudioElement | null = null;
let current: string | null = null;
const listeners = new Set<(id: string | null) => void>();
const set = (id: string | null) => { current = id; listeners.forEach((f) => f(id)); };

export async function togglePreview(a: Asset) {
  if (!el) { el = new Audio(); el.onended = () => set(null); }
  if (current === a.id) { el.pause(); set(null); return; }
  el.src = await fileUrl(a.path);
  el.currentTime = 0;
  el.play().catch(() => {});
  set(a.id);
}
export function stopPreview() { el?.pause(); set(null); }
export function usePreviewId() {
  const [id, setId] = useState<string | null>(current);
  useEffect(() => { listeners.add(setId); return () => { listeners.delete(setId); }; }, []);
  return id;
}
