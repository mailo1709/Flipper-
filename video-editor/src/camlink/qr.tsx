// QR-Code anzeigen (qrcode-generator) und mit der Kamera lesen (jsQR) – beides offline
import { useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import jsQR from 'jsqr';

export function QrCode({ text, size = 280, testid }: { text: string; size?: number; testid?: string }) {
  const svg = useMemo(() => { const q = qrcode(0, 'L'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true }); }, [text]);
  return <div className="bg-white rounded-xl p-1" style={{ width: size, height: size }} data-testid={testid} data-code={text} dangerouslySetInnerHTML={{ __html: svg.replace('<svg ', '<svg width="100%" height="100%" ') }} />;
}

/** Liest QR-Codes aus der Kamera, bis `accept` true liefert */
export function QrScanner({ facing, onText, testid }: { facing: 'user' | 'environment'; onText: (t: string) => boolean | Promise<boolean>; testid?: string }) {
  const vid = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let stop = false, stream: MediaStream | null = null, busy = false;
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 } }, audio: false }).then((s) => {
      if (stop) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; const v = vid.current!; v.srcObject = s; v.play().catch(() => {});
      const tick = async () => {
        if (stop) return;
        if (!busy && v.videoWidth) {
          const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
          cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
          ctx.drawImage(v, 0, 0, cv.width, cv.height);
          const r = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
          if (r?.data) { busy = true; const ok = await onText(r.data); busy = false; if (ok) return; }
        }
        setTimeout(tick, 180);
      };
      tick();
    }).catch((e) => setErr(e?.name === 'NotAllowedError' ? 'Kamera-Zugriff erlaubt? (Einstellungen → Safari → Kamera)' : String(e?.message || e)));
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [facing]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative rounded-xl overflow-hidden bg-black aspect-square w-full max-w-[320px]" data-testid={testid}>
      <video ref={vid} playsInline muted className="w-full h-full object-cover" style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }} />
      <div className="absolute inset-[15%] border-2 border-white/70 rounded-xl pointer-events-none" />
      {err && <div className="absolute inset-0 grid place-items-center p-3 text-center text-sm text-warn bg-black/70">{err}</div>}
    </div>
  );
}
