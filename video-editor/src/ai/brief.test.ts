import { describe, it, expect } from 'vitest';
import { parseBrief } from './brief';
import { arrange } from './director';

describe('parseBrief', () => {
  it('versteht das Beispiel aus dem Auftrag', () => {
    const b = parseBrief('Erstelle daraus ein dynamisches 45-Sekunden-TikTok mit einem spannenden Einstieg und einem überraschenden Ende.');
    expect(b).toMatchObject({ style: 'dynamisch', target: 45, hook: true, twist: true });
  });
  it('Minuten, Musik, ohne Zooms, Titel', () => {
    const b = parseBrief('Ruhiges Video, 1 Minute, epische Musik, ohne Zooms, Titel: "Mein Tag auf See"');
    expect(b).toMatchObject({ style: 'ruhig', target: 60, music: 'episch', zooms: false, title: 'Mein Tag auf See' });
  });
  it('erfindet nichts', () => {
    expect(parseBrief('hallo')).toEqual({ understood: [] });
  });
});

describe('arrange', () => {
  const sh = (assetId: string, score: number, order: number) => ({ assetId, kind: 'video' as const, inPoint: 0, dur: 3, score, speech: false, order });
  it('stärkste Szene zuerst (gekürzt), Überraschung aus anderem Medium am Ende', () => {
    const out = arrange([sh('a', 0.3, 0), sh('b', 0.9, 1), sh('c', 0.5, 2), sh('d', 0.7, 3)], { hook: true, twist: true, style: 'dynamisch' });
    expect(out.map((s) => s.assetId)).toEqual(['b', 'a', 'c', 'd']);
    expect(out[0]).toMatchObject({ role: 'hook' });
    expect(out[0].dur).toBeLessThan(3);
    expect(out.at(-1)).toMatchObject({ role: 'twist', assetId: 'd' });
  });
});
