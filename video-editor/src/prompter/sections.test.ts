import { describe, expect, it } from 'vitest';
import { progress, splitScriptText, syncSections, trimToSpeech } from './sections';

describe('Teleprompter-Abschnitte', () => {
  it('teilt nach Sätzen oder Absätzen', () => {
    expect(splitScriptText('Hallo. Wie geht es? Gut!', 'satz')).toEqual(['Hallo.', 'Wie geht es?', 'Gut!']);
    expect(splitScriptText('Teil eins. Noch was.\n\nTeil zwei.', 'absatz')).toEqual(['Teil eins. Noch was.', 'Teil zwei.']);
  });
  it('behält Aufnahmen bei unverändertem Text', () => {
    const a = syncSections([], 'Eins. Zwei.', 'satz');
    a[1].takes.push({ assetId: 'x', kind: 'audio', dur: 2, at: 0 });
    const b = syncSections(a, 'Null. Eins. Zwei.', 'satz');
    expect(b.map((s) => s.text)).toEqual(['Null.', 'Eins.', 'Zwei.']);
    expect(b[2].takes[0].assetId).toBe('x');
    expect(b[2].id).toBe(a[1].id);
    expect(progress(b).done).toBe(1);
  });
  it('schneidet Stille an Anfang und Ende ab', () => {
    expect(trimToSpeech([[1, 2], [2.5, 4]], 6)).toEqual({ inPoint: 0.88, dur: 3.37 });
    expect(trimToSpeech([], 5)).toEqual({ inPoint: 0, dur: 5 });
  });
});
