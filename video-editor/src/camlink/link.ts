// iPhone ↔ iPad: WebRTC-Verbindung im lokalen Netz (WLAN/Hotspot), Steuerung + Dateiübertragung über einen Datenkanal
import { packSdp, unpackSdp, waitIce, candidateCount } from './signal';

export interface CamCaps {
  zoom?: { min: number; max: number; step: number };
  torch?: boolean;
  focusMode?: string[]; exposureMode?: string[]; whiteBalanceMode?: string[];
  exposureCompensation?: { min: number; max: number; step: number };
  focusDistance?: { min: number; max: number; step: number };
  colorTemperature?: { min: number; max: number; step: number };
}
export interface CamSettings { width?: number; height?: number; frameRate?: number; facingMode?: string; zoom?: number; torch?: boolean; focusMode?: string; exposureMode?: string; whiteBalanceMode?: string; exposureCompensation?: number; focusDistance?: number; colorTemperature?: number }
export interface CamStatus { rec: boolean; recMs: number; level: number; clip: boolean; free?: number; caps: CamCaps; settings: CamSettings; mode: 'av' | 'audio'; mic: string; device: string }
export interface CamCfg { facing?: 'user' | 'environment'; res?: 720 | 1080 | 2160; fps?: 24 | 30 | 60; mode?: 'av' | 'audio'; zoom?: number; torch?: boolean; focusMode?: string; exposureMode?: string; whiteBalanceMode?: string; exposureCompensation?: number; focusDistance?: number; colorTemperature?: number }

export type Msg =
  | { t: 'sdp'; d: RTCSessionDescriptionInit }
  | { t: 'ice'; c: RTCIceCandidateInit }
  | { t: 'st'; s: CamStatus }
  | { t: 'cfg'; c: CamCfg }
  | { t: 'rec'; on: boolean }
  | { t: 'err'; m: string }
  | { t: 'file'; id: string; name: string; mime: string; size: number; dur: number; video: boolean }
  | { t: 'end'; id: string }
  | { t: 'got'; id: string }
  | { t: 'resend'; id: string };

const CHUNK = 64 * 1024;

export class CamLink {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null = null;
  onMsg: (m: Msg) => void = () => {};
  onState: (s: string) => void = () => {};
  onTrack: (s: MediaStream) => void = () => {};
  onFileProgress: (id: string, got: number, size: number) => void = () => {};
  onFile: (meta: Extract<Msg, { t: 'file' }>, blob: Blob) => void = () => {};
  private incoming: { meta: Extract<Msg, { t: 'file' }>; parts: ArrayBuffer[]; got: number } | null = null;
  private remote = new MediaStream();

  constructor(public role: 'host' | 'cam') {
    this.pc = new RTCPeerConnection({ iceServers: [] });
    this.pc.onconnectionstatechange = () => this.onState(this.pc.connectionState);
    this.pc.oniceconnectionstatechange = () => { if (this.pc.iceConnectionState === 'failed') this.onState('failed'); };
    this.pc.ontrack = (e) => {
      for (const t of this.remote.getTracks()) if (t.kind === e.track.kind && t !== e.track) this.remote.removeTrack(t);
      this.remote.addTrack(e.track);
      this.onTrack(this.remote);
    };
    this.pc.onicecandidate = (e) => { if (e.candidate && this.dc?.readyState === 'open') this.send({ t: 'ice', c: e.candidate.toJSON() }); };
    this.pc.ondatachannel = (e) => this.bind(e.channel);
    // Nur die Kamera-Seite verhandelt nach (Spuren hinzufügen) → keine Kollisionen
    this.pc.onnegotiationneeded = async () => {
      if (this.role !== 'cam' || this.dc?.readyState !== 'open') return;
      await this.pc.setLocalDescription(await this.pc.createOffer());
      this.send({ t: 'sdp', d: this.pc.localDescription!.toJSON() });
    };
  }

  private bind(dc: RTCDataChannel) {
    this.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.bufferedAmountLowThreshold = 1 << 20;
    dc.onopen = () => this.onState('open');
    dc.onclose = () => this.onState('closed');
    dc.onmessage = async (e) => {
      if (typeof e.data !== 'string') {
        const inc = this.incoming; if (!inc) return;
        inc.parts.push(e.data as ArrayBuffer); inc.got += (e.data as ArrayBuffer).byteLength;
        this.onFileProgress(inc.meta.id, inc.got, inc.meta.size);
        return;
      }
      const m = JSON.parse(e.data) as Msg;
      if (m.t === 'sdp') {
        await this.pc.setRemoteDescription(m.d);
        if (m.d.type === 'offer') { await this.pc.setLocalDescription(await this.pc.createAnswer()); this.send({ t: 'sdp', d: this.pc.localDescription!.toJSON() }); }
        return;
      }
      if (m.t === 'ice') { await this.pc.addIceCandidate(m.c).catch(() => {}); return; }
      if (m.t === 'file') { this.incoming = { meta: m, parts: [], got: 0 }; this.onFileProgress(m.id, 0, m.size); return; }
      if (m.t === 'end' && this.incoming?.meta.id === m.id) {
        const { meta, parts } = this.incoming; this.incoming = null;
        this.onFile(meta, new Blob(parts, { type: meta.mime }));
        this.send({ t: 'got', id: m.id });
        return;
      }
      this.onMsg(m);
    };
  }

  /** iPad: Angebot als Code erstellen */
  async createOffer(): Promise<string> {
    this.bind(this.pc.createDataChannel('easycut', { ordered: true }));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await waitIce(this.pc);
    const sdp = this.pc.localDescription!.sdp;
    if (!candidateCount(sdp)) throw new Error('Keine Netzwerkverbindung gefunden. WLAN oder Persönlichen Hotspot einschalten.');
    return packSdp(this.pc.localDescription!);
  }
  /** iPhone: Antwort auf den Code des iPads */
  async answer(code: string): Promise<string> {
    const offer = unpackSdp(code);
    if (offer.type !== 'offer') throw new Error('Das ist der Antwort-Code – bitte den QR-Code vom iPad scannen');
    await this.pc.setRemoteDescription(offer);
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await waitIce(this.pc);
    if (!candidateCount(this.pc.localDescription!.sdp)) throw new Error('Keine Netzwerkverbindung gefunden. Beide Geräte ins gleiche WLAN oder an den Hotspot des iPhones.');
    return packSdp(this.pc.localDescription!);
  }
  /** iPad: Antwort-Code des iPhones übernehmen */
  async accept(code: string) {
    const ans = unpackSdp(code);
    if (ans.type !== 'answer') throw new Error('Das ist der Code vom iPad – bitte den Antwort-Code vom iPhone scannen');
    await this.pc.setRemoteDescription(ans);
  }

  send(m: Msg) { if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(m)); }

  async sendFile(meta: Omit<Extract<Msg, { t: 'file' }>, 't'>, blob: Blob, onP?: (sent: number) => void) {
    const dc = this.dc;
    if (!dc || dc.readyState !== 'open') throw new Error('Nicht verbunden');
    this.send({ t: 'file', ...meta });
    for (let o = 0; o < blob.size; o += CHUNK) {
      if (dc.bufferedAmount > 8 * CHUNK * 16) await new Promise<void>((r) => { const f = () => { dc.removeEventListener('bufferedamountlow', f); r(); }; dc.addEventListener('bufferedamountlow', f); });
      if (dc.readyState !== 'open') throw new Error('Verbindung unterbrochen');
      dc.send(await blob.slice(o, o + CHUNK).arrayBuffer());
      onP?.(Math.min(blob.size, o + CHUNK));
    }
    this.send({ t: 'end', id: meta.id });
  }

  close() { try { this.dc?.close(); } catch { /* */ } this.pc.close(); }
}

/** Fähigkeiten der Kamera (was Safari/iOS freigibt) */
export function readCaps(track?: MediaStreamTrack): CamCaps {
  const c: any = (track as any)?.getCapabilities?.() ?? {};
  const rng = (r: any) => (r && typeof r.max === 'number' && r.max > r.min ? { min: r.min, max: r.max, step: r.step || (r.max - r.min) / 100 } : undefined);
  const arr = (a: any) => (Array.isArray(a) && a.length > 1 ? a : undefined);
  return {
    zoom: rng(c.zoom), torch: c.torch === true || (Array.isArray(c.torch) && c.torch.includes(true)) || undefined,
    focusMode: arr(c.focusMode), exposureMode: arr(c.exposureMode), whiteBalanceMode: arr(c.whiteBalanceMode),
    exposureCompensation: rng(c.exposureCompensation), focusDistance: rng(c.focusDistance), colorTemperature: rng(c.colorTemperature),
  };
}
