import { describe, it, expect } from 'vitest';
import { emptyProjectData, type Clip, type ProjectData } from '../types';
import { defaultText } from '../engine/text';
import { checkProject, applyFix, score, readTime, type DoctorCtx } from './doctor';

const v = (id: string, start: number, duration: number, extra: Partial<Clip> = {}): Clip => ({ id, track: 'video', start, duration, assetId: 'a-' + id, inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...extra });
const txt = (id: string, start: number, duration: number, content: string, patch: Partial<NonNullable<Clip['text']>> = {}): Clip => ({ id, track: 'text', start, duration, inPoint: 0, speed: 1, volume: 0, fadeIn: 0, fadeOut: 0, text: { ...defaultText('title', content), ...patch } });
const proj = (clips: Clip[]): ProjectData => ({ ...emptyProjectData(), width: 1080, height: 1920, clips });
const ctx: DoctorCtx = { source: (id) => (id.startsWith('a-') ? { kind: 'video', duration: 10 } : { kind: 'audio', duration: 60 }) };
const ids = (d: ProjectData, c = ctx) => checkProject(d, c).map((i) => i.id);

describe('Project Doctor', () => {
  it('sauberes Projekt: keine Befunde, 100 Punkte', () => {
    const d = proj([v('1', 0, 4), v('2', 4, 4), txt('t', 0.2, 2, 'Hallo Welt', { outlineWidth: 6 })]);
    expect(checkProject(d, ctx)).toEqual([]);
    expect(score([])).toBe(100);
  });

  it('leeres Projekt', () => expect(ids(proj([]))).toEqual(['empty']));

  it('findet Lücken und schließt sie', () => {
    const d = proj([v('1', 0, 3), v('2', 4, 3)]);
    expect(ids(d)).toContain('gaps');
    applyFix(d, 'gaps', ctx);
    expect(d.clips.find((c) => c.id === '2')!.start).toBe(3);
    expect(ids(d)).not.toContain('gaps');
  });

  it('winzige Reste werden entfernt, Texte bleiben', () => {
    const d = proj([v('1', 0, 3), v('x', 3, 0.05), v('2', 3.05, 3), txt('t', 0, 2, 'Hi', { outlineWidth: 6 })]);
    expect(ids(d)).toContain('slivers');
    applyFix(d, 'slivers', ctx);
    expect(d.clips.map((c) => c.id)).toEqual(['1', '2', 't']);
    expect(d.clips[1].start).toBe(3);
  });

  it('Clip länger als die Datei wird gekürzt (Freeze bleibt)', () => {
    const d = proj([v('1', 0, 6, { inPoint: 6 }), v('2', 6, 20, { freeze: true } as any)]);
    const iss = checkProject(d, ctx).find((i) => i.id === 'overrun')!;
    expect(iss.level).toBe('fehler');
    expect(iss.clips).toEqual(['1']);
    applyFix(d, 'overrun', ctx);
    expect(d.clips[0].duration).toBe(4);
    expect(d.clips[1].start).toBe(4);
  });

  it('Ton nach dem Bildende wird am Ende ausgeblendet', () => {
    const m: Clip = { id: 'm', track: 'music', start: 0, duration: 30, assetId: 'mus', inPoint: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0 };
    const d = proj([v('1', 0, 5), m]);
    expect(ids(d)).toContain('overhang');
    applyFix(d, 'overhang', ctx);
    expect(d.clips.find((c) => c.id === 'm')).toMatchObject({ duration: 5, fadeOut: 0.5 });
  });

  it('Text: zu klein, unter der TikTok-Oberfläche, zu kurz, ohne Kontrast', () => {
    const t = txt('t', 0, 0.5, 'Das ist ein ziemlich langer Satz mit vielen Wörtern', { size: 30, y: 0.9, outlineWidth: 0, shadowBlur: 0, box: false });
    const d = proj([v('1', 0, 5), t]);
    expect(ids(d)).toEqual(expect.arrayContaining(['textsize', 'safezone', 'readtime', 'contrast']));
    for (const f of ['textsize', 'safezone', 'readtime', 'contrast'] as const) applyFix(d, f, ctx);
    const tt = d.clips.find((c) => c.id === 't')!;
    expect(tt.text!.size).toBeGreaterThanOrEqual(64);
    expect(tt.text!.y).toBeLessThanOrEqual(0.8);
    expect(tt.duration).toBeCloseTo(readTime(tt.text!.content));
    expect(tt.text!.outlineWidth).toBeGreaterThan(0);
    expect(ids(d)).toEqual([]);
  });

  it('Querformat: keine Warnung zur TikTok-Oberfläche', () => {
    const d = { ...proj([v('1', 0, 5), txt('t', 0, 3, 'Hi', { y: 0.95, outlineWidth: 6 })]), width: 1920, height: 1080 };
    expect(ids(d)).not.toContain('safezone');
  });

  it('Lautheit: Übersteuerung ist ein Fehler, Abweichung eine Warnung', () => {
    const d = proj([v('1', 0, 5)]);
    expect(checkProject(d, { ...ctx, loud: { lufs: -10, peak: 0 } })[0]).toMatchObject({ id: 'clip', level: 'fehler', fix: 'loud' });
    expect(ids(d, { ...ctx, loud: { lufs: -22, peak: -6 } })).toContain('loud');
    expect(ids(d, { ...ctx, loud: { lufs: -14.5, peak: -2 } })).toEqual([]);
  });

  it('fehlende Dateien: Fehler zuerst, Reparatur entfernt die Clips', () => {
    const d = proj([v('1', 0, 3), v('2', 3, 3)]);
    const c2 = { ...ctx, missing: [{ assetId: 'a-2', title: 'Strand.mov' }] };
    const iss = checkProject(d, c2);
    expect(iss[0].id).toBe('missing');
    applyFix(d, 'missing', c2);
    expect(d.clips.map((c) => c.id)).toEqual(['1']);
    expect(score(iss)).toBeLessThan(100);
  });
});
