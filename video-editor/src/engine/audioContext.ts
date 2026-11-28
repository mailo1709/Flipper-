let ctx: AudioContext | null = null;
export function getAudioContext(): AudioContext {
  if (!ctx) {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 }) as AudioContext;
  }
  return ctx;
}
/** Auf iOS muss der AudioContext durch eine Nutzergeste entsperrt werden */
export function unlockAudio() {
  const c = getAudioContext();
  if (c.state !== 'running') c.resume().catch(() => {});
}

const bufferCache = new Map<string, Promise<AudioBuffer | null>>();
/** Audio dekodieren (gecacht pro Pfad). Liefert null, wenn keine Tonspur. */
export function decodeAudio(key: string, load: () => Promise<Blob>): Promise<AudioBuffer | null> {
  let p = bufferCache.get(key);
  if (!p) {
    p = load()
      .then((b) => b.arrayBuffer())
      .then(
        (ab) =>
          new Promise<AudioBuffer | null>((res) => {
            // Callback-Form für ältere Safari-Versionen
            getAudioContext().decodeAudioData(ab, (buf) => res(buf), () => res(null));
          }),
      )
      .catch(() => null);
    bufferCache.set(key, p);
  }
  return p;
}
export function forgetAudio(key: string) { bufferCache.delete(key); }
