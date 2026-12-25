import { describe, expect, it } from 'vitest';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import { integerDraft, textTooLong, urlErrorCode } from './-module-validation';

const urlRule = appConfigurationRegister.eventsSuggestionUrl.save;
const dotCount = appConfigurationRegister.eventsCalendarDotCount.save;

describe('Shared field validation', () => {
  it.each([
    ['https://a.example.org/pfad', undefined],
    ['http://a.example.org', 'scheme'],
    ['https:a.example.org', 'scheme'],
    ['a.example.org', 'scheme'],
    ['https://user:pass@a.example.org', 'credentials'],
    ['https://@a.example.org', 'host'],
    ['https:///a.example.org', 'host'],
    ['https://a.exa\u00admple.org', 'host'],
    ['https://0x7f.1', 'host'],
    ['https://münchen.de', undefined],
    ['https://a.example.org:443/pfad', undefined],
    ['https://a.example.org:99999', 'scheme'],
    ['https://a.example.org/a b', 'characters'],
    ['https://a.example.org\\a', 'characters'],
    [`https://a.example.org/${'a'.repeat(2048)}`, 'length'],
  ])('names the problem of the address %s', (value, code) => {
    expect(urlErrorCode(value, urlRule)).toBe(code);
  });

  it('reads whole numbers within the bounds of the save rule', () => {
    expect(integerDraft('3', dotCount)).toEqual({ value: 3 });
    expect(integerDraft(' 3 ', dotCount)).toEqual({ value: 3 });
    expect(integerDraft('11', dotCount)).toEqual({ error: { min: 1, max: 10 } });
    expect(integerDraft('0', dotCount)).toEqual({ error: { min: 1, max: 10 } });
    expect(integerDraft('1.5', dotCount)).toEqual({ error: { min: 1, max: 10 } });
    expect(integerDraft('abc', dotCount)).toEqual({ error: { min: 1, max: 10 } });
    expect(integerDraft('-2', dotCount)).toEqual({ error: { min: 1, max: 10 } });
  });

  it('names the maximum length only when a text is too long', () => {
    const title = appConfigurationRegister.eventsSuggestionTitle.save;
    expect(textTooLong('a'.repeat(40), title)).toBeUndefined();
    expect(textTooLong('a'.repeat(41), title)).toBe(40);
    expect(textTooLong(' kurz ', title)).toBeUndefined();
  });
});
