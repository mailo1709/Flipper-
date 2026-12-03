import { describe, expect, it } from 'vitest';
import { pickTags } from './tagger';
import { LABELS } from './clipModel';

describe('Bild-KI → Stichwörter', () => {
  it('nimmt die wahrscheinlichsten (max. 3), deutsche Wörter', () => {
    const scores = LABELS.map(([l], i) => ({ label: l, score: i === 0 ? 0.5 : i === 2 ? 0.3 : i === 7 ? 0.13 : 0.001 }));
    expect(pickTags(scores)).toEqual(['meer', 'schiff', 'sonnenuntergang']);
  });
  it('mindestens ein Stichwort, auch wenn alles unsicher ist', () => {
    const scores = LABELS.map(([l], i) => ({ label: l, score: i === 5 ? 0.05 : 0.02 }));
    expect(pickTags(scores)).toEqual(['strand']);
  });
});
