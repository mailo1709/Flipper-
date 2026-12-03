import { describe, it, expect } from 'vitest';
import type { Clip } from '../types';
import { animationFromClip, keyframesFor, BUILTIN_ANIMS, buildAnimation, DEFAULT_BUILD, sampleAnimation, presetFromClip, applyPresetTo, presetGroupsOf, sequenceFrom, instantiate } from './userLibCore';
import { transformAt, easeKey } from '../engine/motion';

const clip = (p: Partial<Clip> = {}): Clip => ({ id: 'c1', track: 'overlay', start: 2, duration: 4, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...p });

describe('Bewegungskurven', () => {
  it('Start/Ende stimmen, Federn schwingt über', () => {
    for (const k of ['linear', 'ease', 'in', 'out', 'bounce', 'elastic', 'spring', 'expo', 'back', 'smooth'] as const) { expect(easeKey(k, 0)).toBeCloseTo(0); expect(easeKey(k, 1)).toBeCloseTo(1); }
    expect(easeKey('in', 0.5)).toBeLessThan(0.5);
    expect(easeKey('out', 0.5)).toBeGreaterThan(0.5);
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => easeKey('bounce', i / 49)))).toBeGreaterThan(1);
    expect(easeKey('hold', 0.99)).toBe(0);
  });
});

describe('Eigene Animationen', () => {
  it('speichern relativ und auf andere Position/Länge übertragen', () => {
    const src = clip({ transform: { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }, keyframes: [
      { t: 0, x: 0.1, y: 0.5, scale: 0.5, rotation: 0, opacity: 0, ease: 'linear' },
      { t: 1, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1, ease: 'out' },
    ] });
    const a = animationFromClip(src, 'start')!;
    expect(a.keys[0]).toMatchObject({ t: 0, dx: -0.4, sm: 0.5, om: 0 });
    // Anderer Clip: Sticker oben rechts, doppelt so groß, 10 s lang
    const dst = clip({ duration: 10, transform: { x: 0.8, y: 0.2, scale: 2, rotation: 0, opacity: 1 } });
    const ks = keyframesFor(dst, a);
    expect(ks.map((k) => k.t)).toEqual([0, 1]);
    expect(ks[0].x).toBeCloseTo(0.4); expect(ks[0].scale).toBeCloseTo(1); expect(ks[1]).toMatchObject({ x: 0.8, y: 0.2, scale: 2, ease: 'out' });
  });
  it('„Ganze Länge“ dehnt sich, „Ende“ sitzt am Clipende', () => {
    const src = clip({ keyframes: [{ t: 0, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }, { t: 4, x: 0.5, y: 0.5, scale: 2, rotation: 0, opacity: 1 }] });
    const st = animationFromClip(src, 'stretch')!;
    expect(keyframesFor(clip({ duration: 8 }), st).map((k) => k.t)).toEqual([0, 8]);
    const out = BUILTIN_ANIMS.find((b) => b.id === 'fadeout')!.anim;
    const ks = keyframesFor(clip({ duration: 3 }), out);
    expect(ks.map((k) => k.t)).toEqual([2.6, 3]);
    const c = clip({ duration: 3, keyframes: ks });
    expect(transformAt(c, 3).opacity).toBe(0);
    expect(transformAt(c, 1).opacity).toBe(1);
  });
  it('alle eingebauten Animationen enden in der Ausgangslage (außer Ausblenden/Pulsieren/Heran)', () => {
    for (const b of BUILTIN_ANIMS) {
      const ks = keyframesFor(clip({ duration: 5 }), b.anim);
      expect(ks.length).toBeGreaterThan(1);
      if (b.anim.mode === 'start') expect(ks[ks.length - 1]).toMatchObject({ x: 0.5, y: 0.5, scale: 1, opacity: 1 });
    }
  });
  it('zu wenige Keyframes → keine Animation', () => { expect(animationFromClip(clip(), 'start')).toBeNull(); });
});

describe('Presets', () => {
  const src = clip({ track: 'video', duration: 2, filter: 'noir', lut: 'look-1', effect: 'vhs', effectIntensity: 0.4, speed: 2, transitionIn: { type: 'glitch', duration: 0.5 },
    keyframes: [{ t: 0, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }, { t: 2, x: 0.5, y: 0.5, scale: 1.5, rotation: 0, opacity: 1 }] });
  it('erkennt eingestellte Gruppen', () => { expect(presetGroupsOf(src)).toEqual(['color', 'effect', 'motion', 'transition', 'speed']); });
  it('übernimmt nur gewählte Gruppen, passt Keyframes an', () => {
    const p = presetFromClip(src, ['color', 'motion']);
    const r = applyPresetTo(clip({ duration: 6 }), p);
    expect(r.filter).toBe('noir'); expect(r.lut).toBe('look-1'); expect(r.effect).toBeUndefined(); expect(r.speed).toBe(1);
    expect(r.keyframes!.map((k) => k.t)).toEqual([0, 6]);
  });
  it('setzt Teile der Gruppe zurück, die der Quell-Clip nicht hat', () => {
    const p = presetFromClip(clip({ filter: 'warm' }), ['color']);
    const r = applyPresetTo(clip({ filter: 'noir', lut: 'look-9', lutIntensity: 0.5 }), p);
    expect(r.filter).toBe('warm'); expect(r.lut).toBeUndefined(); expect(r.lutIntensity).toBeUndefined();
  });
  it('Übergang nur auf der Hauptspur, Text-Stil ohne Inhalt', () => {
    const p = presetFromClip(src, ['transition']);
    expect(applyPresetTo(clip({ track: 'overlay' }), p).transitionIn).toBeUndefined();
    expect(applyPresetTo(clip({ track: 'video' }), p).transitionIn?.type).toBe('glitch');
    const t = clip({ track: 'text', text: { content: 'Hallo', color: '#ff0000', size: 90 } as any });
    const tp = presetFromClip(t, ['text']);
    expect((tp.data.text as any).content).toBeUndefined();
    const r = applyPresetTo(clip({ track: 'text', text: { content: 'Anders', color: '#fff', size: 40 } as any }), tp);
    expect(r.text).toMatchObject({ content: 'Anders', color: '#ff0000', size: 90 });
  });
});

describe('Sequenzen', () => {
  it('relativ speichern, mit neuen IDs und Gruppen einfügen', () => {
    const a = clip({ id: 'a', start: 5, group: 'g1' }), b = clip({ id: 'b', start: 6.5, group: 'g1', track: 'text' });
    const s = sequenceFrom([a, b]);
    expect(s.clips.map((c) => c.start)).toEqual([0, 1.5]); expect(s.length).toBeCloseTo(5.5);
    const ins = instantiate(s, 10);
    expect(ins.map((c) => c.start)).toEqual([10, 11.5]);
    expect(ins[0].id).not.toBe('a'); expect(ins[0].group).toBe(ins[1].group); expect(ins[0].group).not.toBe('g1');
  });
});

describe('Animationen: Auswahl, Vorschau, Baukasten', () => {
  it('über 30 eingebaute Animationen in drei Gruppen, eindeutige IDs', () => {
    expect(BUILTIN_ANIMS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(BUILTIN_ANIMS.map((b) => b.id)).size).toBe(BUILTIN_ANIMS.length);
    for (const g of ['in', 'out', 'loop']) expect(BUILTIN_ANIMS.filter((b) => b.group === g).length).toBeGreaterThanOrEqual(8);
  });
  it('Vorschau liefert gültige Werte ohne NaN', () => {
    for (const b of BUILTIN_ANIMS) for (const f of sampleAnimation(b.anim, 12)) for (const v of Object.values(f)) expect(Number.isFinite(v)).toBe(true);
  });
  it('Baukasten: Rein endet in Ausgangslage, Raus beginnt dort, Dauerhaft kehrt zurück', () => {
    const c = clip({ duration: 4 });
    const inn = keyframesFor(c, buildAnimation({ ...DEFAULT_BUILD, kind: 'in', dx: -0.6, dy: 0, duration: 0.5 }));
    expect(inn[0].x).toBeCloseTo(-0.1); expect(inn[0].opacity).toBe(0); expect(inn[inn.length - 1]).toMatchObject({ t: 0.5, x: 0.5, opacity: 1 });
    const out = keyframesFor(c, buildAnimation({ ...DEFAULT_BUILD, kind: 'out', duration: 1 }));
    expect(out[0]).toMatchObject({ t: 3, y: 0.5 }); expect(out[out.length - 1]).toMatchObject({ t: 4, opacity: 0 });
    const loop = keyframesFor(c, buildAnimation({ ...DEFAULT_BUILD, kind: 'loop', dx: 0, dy: 0, scale: 1.2, fade: false, repeats: 3 }));
    expect(loop.length).toBe(7); expect(loop[6]).toMatchObject({ t: 4, scale: 1 }); expect(loop[1].scale).toBeCloseTo(1.2);
  });
});
