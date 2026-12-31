import { describe, expect, it } from 'vitest';
import { newsDateFormats } from '@sva/sva-mainserver/app-configuration';
import { dateFormatExample, dateFormatLabel } from './-news-date-format';

describe('dateFormatExample', () => {
  it('shows the three offered formats as the app does (moment, German)', () => {
    expect(newsDateFormats.map(dateFormatExample)).toEqual([
      '12.03.2026',
      '12.03.2026, 14:30 Uhr',
      'Do., 12. März 2026',
    ]);
  });

  it.each([
    ['DD.MM.YY', '12.03.26'],
    ['D. MMM YYYY', '12. März 2026'],
    ['dddd, D. MMMM', 'Donnerstag, 12. März'],
    ['ddd H:mm [Uhr]', 'Do. 14:30 Uhr'],
    ['[am] DD/M', 'am 12/3'],
    ['LL', '12. März 2026'],
  ])('reads %s', (format, example) => {
    expect(dateFormatExample(format)).toBe(example);
  });

  it('gives no example for a token it does not know', () => {
    for (const format of ['x', 'DD.MM.YYYY GGGG', 'Q']) expect(dateFormatExample(format)).toBeUndefined();
  });
});

describe('dateFormatLabel', () => {
  it.each([
    ['DD.MM.YY', 'Eigenes Format: TT.MM.JJ (z. B. 12.03.26)'],
    ['[Datum: ]DD.MM.YYYY', 'Eigenes Format: [Datum: ]TT.MM.JJJJ (z. B. Datum: 12.03.2026)'],
    ['Do MMMM YYYY', 'Eigenes Format: Do MMMM JJJJ (z. B. 12. März 2026)'],
    ['GGGG', 'Eigenes Format: GGGG'],
  ])('spells only day and year letters of %s in German', (format, label) => {
    expect(dateFormatLabel(format)).toBe(label);
  });
});
