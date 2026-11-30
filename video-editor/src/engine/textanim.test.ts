import { describe, it, expect } from 'vitest';
import { vi } from 'vitest';
vi.mock('../store/actions', () => ({ baseClip: () => ({}) }));
vi.mock('../db/db', () => ({ db: {}, getSetting: async (_k: string, d: unknown) => d, setSetting: async () => {} }));
import { textAnimState, marqueeOffset, TEXT_ANIMS, TEXT_LOOPS } from './effects';
import { easeTransition } from './resolve';
import { TEMPLATES, TEMPLATE_CATEGORIES } from '../store/templates';
import { TEXT_PRESETS } from './text';

describe('Text-Animationen', () => {
  it('jede Ein-Animation endet im Normalzustand', () => {
    for (const a of TEXT_ANIMS) {
      const s = textAnimState(a.id, 'none', 0.5, 0.5, 5);
      expect(s.opacity).toBeCloseTo(1, 2);
      expect(s.scale).toBeCloseTo(1, 2);
      expect(s.rot).toBeCloseTo(0, 2);
      expect(s.words).toBe(1);
    }
  });
  it('Wort für Wort startet ohne Wörter', () => expect(textAnimState('words', 'none', 1, 0, 5).words).toBe(0));
  it('Dauer-Animationen bewegen sich über die Zeit', () => {
    for (const l of TEXT_LOOPS.filter((x) => x.id !== 'none' && x.id !== 'marquee')) {
      const vals = [0.1, 0.37, 0.6, 0.83].map((t) => JSON.stringify(textAnimState('none', 'none', 0.3, 1 + t, 10, l.id)));
      expect(new Set(vals).size, l.id).toBeGreaterThan(1);
    }
  });
  it('Lauftext startet rechts außerhalb und läuft nach links', () => {
    expect(marqueeOffset(0, 1, 0.4)).toBeCloseTo(0.7);
    expect(marqueeOffset(2, 1, 0.4)).toBeLessThan(0.7);
    expect(marqueeOffset(2, 1, 0.4)).toBeGreaterThan(-0.7);
  });
});

describe('Übergänge', () => {
  it('jede Bewegungsart läuft von 0 nach 1', () => {
    for (const e of ['linear', 'smooth', 'fast', 'slow', 'bounce'] as const) {
      expect(easeTransition(e, 0)).toBeCloseTo(0, 5);
      expect(easeTransition(e, 1)).toBeCloseTo(1, 5);
    }
  });
});

describe('Vorlagen', () => {
  it('mindestens 25 Vorlagen, jede Kategorie belegt, alle Text-Stile vorhanden', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(25);
    for (const c of TEMPLATE_CATEGORIES) expect(TEMPLATES.some((t) => t.category === c), c).toBe(true);
    const names = new Set(TEXT_PRESETS.map((p) => p.label));
    for (const t of TEMPLATES) for (const x of t.texts) expect(names.has(x.preset), `${t.id}: ${x.preset}`).toBe(true);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });
});
