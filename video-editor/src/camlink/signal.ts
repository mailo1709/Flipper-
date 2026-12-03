// Kopplung ohne Server: Verbindungsdaten (SDP) komprimiert als kurzer Text / QR-Code
import { deflateSync, inflateSync, strToU8, strFromU8 } from 'fflate';

const PREFIX = 'EC1';

function toB64Url(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

/** Unnötige Zeilen entfernen, damit der QR-Code klein bleibt (nur Datenkanal-Angebot) */
export function slimSdp(sdp: string): string {
  return sdp.split(/\r?\n/).filter((l) => l && !/^a=(extmap-allow-mixed|msid-semantic)/.test(l)).join('\r\n') + '\r\n';
}

export function packSdp(d: RTCSessionDescriptionInit): string {
  const kind = d.type === 'offer' ? 'O' : 'A';
  return PREFIX + kind + toB64Url(deflateSync(strToU8(slimSdp(d.sdp ?? '')), { level: 9 }));
}

/** Nimmt einen Code oder einen Link (…#cam=CODE) entgegen */
export function unpackSdp(text: string): RTCSessionDescriptionInit {
  const m = text.trim().match(/EC1([OA])([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('Das ist kein easyCut-Kopplungscode');
  const sdp = strFromU8(inflateSync(fromB64Url(m[2])));
  return { type: m[1] === 'O' ? 'offer' : 'answer', sdp };
}

export function pairUrl(code: string): string {
  return `${location.origin}${location.pathname}#cam=${code}`;
}

/** Warten, bis alle (lokalen) Netzwerkadressen gesammelt sind – ohne STUN dauert das nur Millisekunden */
export function waitIce(pc: RTCPeerConnection, ms = 2500): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(done, ms);
    function done() { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', chk); res(); }
    function chk() { if (pc.iceGatheringState === 'complete') done(); }
    pc.addEventListener('icegatheringstatechange', chk);
  });
}

/** Anzahl der Netzwerkadressen im Angebot (0 = keine Verbindung möglich) */
export const candidateCount = (sdp: string) => (sdp.match(/^a=candidate:/gm) ?? []).length;
