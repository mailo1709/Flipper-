// Personen-Freistellung mit MediaPipe Selfie Segmentation (läuft lokal, Dateien liegen in /mediapipe)
type Seg = {
  setOptions(o: { modelSelection?: number; selfieMode?: boolean }): void;
  onResults(fn: (r: { segmentationMask: CanvasImageSource }) => void): void;
  initialize(): Promise<void>;
  send(i: { image: HTMLCanvasElement }): Promise<void>;
};

let loading: Promise<Seg> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let lastMask: CanvasImageSource | null = null;
const base = () => new URL('mediapipe/', document.baseURI).href;

function loadScript(src: string) {
  return new Promise<void>((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.async = true; s.crossOrigin = 'anonymous';
    s.onload = () => res(); s.onerror = () => rej(new Error('Freistell-Modul fehlt (App neu laden, solange Internet da ist)'));
    document.head.appendChild(s);
  });
}

export function loadSegmenter(): Promise<Seg> {
  if (!loading) {
    loading = (async () => {
      if (!(window as any).SelfieSegmentation) await loadScript(base() + 'selfie_segmentation.js');
      const S = (window as any).SelfieSegmentation;
      const seg: Seg = new S({ locateFile: (f: string) => base() + f });
      seg.setOptions({ modelSelection: 0, selfieMode: false });
      seg.onResults((r) => { lastMask = r.segmentationMask; });
      await seg.initialize();
      return seg;
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

const input = document.createElement('canvas');

/**
 * Maske (Person = deckend) für ein Bild/Videobild. Ergebnis: Canvas in Größe w×h, Alpha = Person.
 * Aufrufe laufen nacheinander (MediaPipe verarbeitet ein Bild zur Zeit).
 */
export function segment(src: CanvasImageSource, sw: number, sh: number, out?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const job = queue.then(async () => {
    const seg = await loadSegmenter();
    const W = 256, H = Math.max(2, Math.round((256 * sh) / sw));
    input.width = W; input.height = H;
    input.getContext('2d')!.drawImage(src, 0, 0, W, H);
    lastMask = null;
    await seg.send({ image: input });
    if (!lastMask) throw new Error('Keine Maske erhalten');
    const o = out ?? document.createElement('canvas');
    o.width = W; o.height = H;
    const g = o.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    g.drawImage(lastMask, 0, 0, W, H);
    return o;
  });
  queue = job.catch(() => {});
  return job;
}
