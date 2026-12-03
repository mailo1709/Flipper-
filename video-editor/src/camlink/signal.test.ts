import { describe, it, expect } from 'vitest';
import { packSdp, unpackSdp, candidateCount } from './signal';
import qrcode from 'qrcode-generator';

const SDP = ['v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:1 1 udp 2122260223 192.168.1.23 54321 typ host generation 0 network-id 1',
  'a=candidate:2 1 tcp 1518280447 192.168.1.23 9 typ host tcptype active generation 0',
  'a=ice-ufrag:abcd', 'a=ice-pwd:0123456789abcdefghijklmn', 'a=ice-options:trickle',
  'a=fingerprint:sha-256 6B:8B:F0:65:5F:78:E2:51:3B:AC:6F:F3:3F:46:1B:35:DC:B8:5F:64:1A:24:C2:43:F0:A1:58:D0:A1:2C:19:08',
  'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n');

describe('Kopplungscode', () => {
  it('packt und entpackt ein Angebot verlustfrei (ohne unnötige Zeilen)', () => {
    const code = packSdp({ type: 'offer', sdp: SDP });
    expect(code.startsWith('EC1O')).toBe(true);
    const back = unpackSdp('https://x.example/app/#cam=' + code);
    expect(back.type).toBe('offer');
    expect(back.sdp).toContain('a=fingerprint:sha-256 6B:8B');
    expect(back.sdp).not.toContain('extmap-allow-mixed');
    expect(candidateCount(back.sdp!)).toBe(2);
    expect(code.length).toBeLessThan(650);
  });
  it('passt als Link in einen gut scannbaren QR-Code', () => {
    const url = 'https://mailo1709.github.io/easycut.com/#cam=' + packSdp({ type: 'offer', sdp: SDP });
    const q = qrcode(0, 'L'); q.addData(url); q.make();
    expect(q.getModuleCount()).toBeLessThanOrEqual(97); // Version ≤ 20
  });
  it('lehnt fremde Codes ab', () => {
    expect(() => unpackSdp('hallo')).toThrow(/Kopplungscode/);
  });
});
