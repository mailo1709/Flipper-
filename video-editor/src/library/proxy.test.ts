import { describe, it, expect } from 'vitest';
import { proxyDims, needsProxy } from './proxyCore';

describe('Proxys', () => {
  it('kurze Seite 540 px, gerade, Seitenverhältnis bleibt', () => {
    expect(proxyDims(3840, 2160)).toEqual({ W: 960, H: 540 });
    expect(proxyDims(1080, 1920)).toEqual({ W: 540, H: 960 });
    expect(proxyDims(1442, 2562)).toEqual({ W: 540, H: 960 });
    expect(proxyDims(480, 854)).toEqual({ W: 480, H: 854 }); // nie größer als das Original
  });
  it('nur für große Videos ohne Proxy', () => {
    expect(needsProxy({ kind: 'video', width: 3840, height: 2160 })).toBe(true);
    expect(needsProxy({ kind: 'video', width: 1280, height: 720 })).toBe(false);
    expect(needsProxy({ kind: 'video', width: 3840, height: 2160, proxyPath: 'x' })).toBe(false);
    expect(needsProxy({ kind: 'image', width: 4000, height: 3000 })).toBe(false);
  });
});
