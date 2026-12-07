import { describe, expect, it } from 'vitest';
import { DICT, translate } from '../i18n/dict';

describe('i18n', () => {
  it('English and Indonesian define exactly the same keys, none empty', () => {
    const en = Object.keys(DICT.en).sort();
    const id = Object.keys(DICT.id).sort();
    expect(id).toEqual(en);
    for (const k of en) {
      expect(DICT.en[k as keyof typeof DICT.en].length, k).toBeGreaterThan(0);
      expect(DICT.id[k as keyof typeof DICT.id].length, k).toBeGreaterThan(0);
    }
  });
  it('uses the exact required invalid-claim wording in both languages', () => {
    expect(DICT.en.invalidClaim).toBe("Your tiles don't meet the requirements — no valid meld can be made with this tile.");
    expect(DICT.id.invalidClaim).toBe('Ubin kamu tidak memenuhi syarat — tidak ada kombinasi yang bisa dibuat dari ubin ini.');
    expect(DICT.id.drawTile).toBe('AMBIL UBIN');
    expect(DICT.id.discardTile).toBe('BUANG UBIN');
  });
  it('keeps the same placeholders in both languages', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    for (const k of Object.keys(DICT.en) as (keyof typeof DICT.en)[]) expect(ph(DICT.id[k]), k).toBe(ph(DICT.en[k]));
  });
  it('interpolates', () => {
    expect(translate('en', 'wins', { name: 'Mei' })).toBe('Mei wins');
    expect(translate('id', 'round', { n: 1 })).toBe('Ronde: Timur 1');
  });
});
