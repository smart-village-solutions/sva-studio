import { describe, expect, it } from 'vitest';

import { introSlides } from '../app-configuration-intro.js';
import type { AppConfigurationSave } from '../app-configuration.js';
import {
  changedAppConfigurationMinimums,
  readAppConfigurationFields,
  reconcileAppConfiguration,
  validateAppConfigurationChanges,
} from './app-configuration-reconciliation.js';

/** Intro slides in `appIntroSlides` (general, decision 7; contract, decision 8). */
const read = (raw: string) => {
  const fields = readAppConfigurationFields(raw, 'appIntroSlides');
  if (fields === null) throw new Error('unreadable configuration');
  return fields;
};
const welcome = { title: 'Willkommen', text: 'Hallo', image: 'https://x.de/a.png', video: 'v.mp4' };
const privacy = {
  title: 'Datenschutz',
  text: 'Bitte zustimmen',
  image: 'https://x.de/b.png',
  onLeaveSlide: 'termsAndConditions',
  contentName: 'datenschutz',
};
const stored = JSON.stringify([welcome, privacy]);

type Slide = Record<string, unknown> & { origin: number | null };
const loaded = (raw: string) => {
  const projected = read(raw).introSlides;
  if (projected?.state !== 'value') throw new Error('no slides');
  return projected.value as (Slide & { origin: number; fingerprint: string })[];
};
/** The loaded slides as an edit: same order, no fingerprint. */
const edit = (raw: string): Slide[] =>
  loaded(raw).map(({ fingerprint: _fingerprint, ...slide }) => slide);
const request = (raw: string, set: Slide[]): AppConfigurationSave => ({
  id: '7',
  baselineRevision: 'old',
  baseline: read(raw),
  changes: { introSlides: { set } } as AppConfigurationSave['changes'],
});
const save = (raw: string, set: Slide[]) => {
  const validated = validateAppConfigurationChanges(request(raw, set));
  if (validated.status === 'invalid') return validated;
  return reconcileAppConfiguration(raw, read(raw), 'old', validated.input);
};
const slidesOf = (result: ReturnType<typeof save>) => {
  if (result.status !== 'ready') throw new Error(`not ready: ${JSON.stringify(result)}`);
  return JSON.parse(result.content) as Record<string, unknown>[];
};

describe('Reading intro slides', () => {
  it('projects the edited keys of each slide with its origin', () => {
    expect(edit(stored)).toEqual([
      { origin: 0, title: 'Willkommen', text: 'Hallo', image: 'https://x.de/a.png' },
      { origin: 1, ...privacy },
    ]);
  });

  it('projects slides the app drops, so they keep their values', () => {
    const raw = JSON.stringify([
      { title: 'Ohne Bild', text: 'x' },
      { ...welcome, onLeaveSlide: 'camera' },
    ]);
    expect(edit(raw)).toEqual([
      { origin: 0, title: 'Ohne Bild', text: 'x' },
      {
        origin: 1,
        title: 'Willkommen',
        text: 'Hallo',
        image: 'https://x.de/a.png',
        onLeaveSlide: 'camera',
      },
    ]);
  });

  it('reads an empty list and refuses entries it cannot keep', () => {
    expect(read('[]').introSlides).toEqual({ state: 'value', value: [] });
    expect(read('[{"title":5}]').introSlides).toEqual({ state: 'unsupported' });
    expect(read('["x"]').introSlides).toEqual({ state: 'unsupported' });
    expect(readAppConfigurationFields('{}', 'appIntroSlides')).toBeNull();
  });
});

describe('Saving intro slides', () => {
  it('writes nothing without a difference', () => {
    expect(save(stored, edit(stored))).toEqual({ status: 'ready', content: stored });
  });

  it('keeps unknown keys of a moved slide', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(slidesOf(save(stored, [second, first]))).toEqual([privacy, welcome]);
  });

  it('changes a title and keeps the other keys', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(slidesOf(save(stored, [{ ...first, title: ' Hallo ' }, second]))[0]).toEqual({
      ...welcome,
      title: 'Hallo',
    });
  });

  it('removes a slide', () => {
    const [, second] = edit(stored) as [Slide, Slide];
    expect(slidesOf(save(stored, [second]))).toEqual([privacy]);
  });

  it('requires title, text and image on a changed slide', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(save(stored, [{ ...first, image: '' }, second])).toEqual({
      status: 'invalid',
      errors: [{ field: 'introSlides', code: 'missingRequired', item: { index: 0, key: 'image' } }],
    });
  });

  it('refuses images other than https without credentials', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    for (const image of ['http://x.de/a.png', 'https://nutzer:passwort@example.org/a.png'])
      expect(save(stored, [{ ...first, image }, second])).toEqual({
        status: 'invalid',
        errors: [{ field: 'introSlides', code: 'invalidValue', item: { index: 0, key: 'image' } }],
      });
  });

  it('keeps an unchanged invalid slide while another one changes', () => {
    const raw = JSON.stringify([
      { title: 'Ohne Bild', text: 'x', onLeaveSlide: 'camera' },
      welcome,
    ]);
    const [first, second] = edit(raw) as [Slide, Slide];
    expect(slidesOf(save(raw, [first, { ...second, text: 'Neu' }]))).toEqual([
      { title: 'Ohne Bild', text: 'x', onLeaveSlide: 'camera' },
      { ...welcome, text: 'Neu' },
    ]);
  });

  it('offers only the four app actions as a new value', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(save(stored, [{ ...first, onLeaveSlide: 'camera' }, second])).toEqual({
      status: 'invalid',
      errors: [
        { field: 'introSlides', code: 'invalidValue', item: { index: 0, key: 'onLeaveSlide' } },
      ],
    });
    expect(
      slidesOf(save(stored, [{ ...first, onLeaveSlide: 'pushNotifications' }, second]))[0]
    ).toMatchObject({ onLeaveSlide: 'pushNotifications' });
  });

  it('allows the privacy file only with the privacy action', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(save(stored, [{ ...first, contentName: 'datenschutz' }, second])).toEqual({
      status: 'invalid',
      errors: [
        { field: 'introSlides', code: 'invalidValue', item: { index: 0, key: 'contentName' } },
      ],
    });
  });

  it('removes the action key with „Nichts weiter“', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(
      slidesOf(
        save(stored, [first, { ...second, onLeaveSlide: undefined, contentName: undefined }])
      )[1]
    ).toEqual({ title: 'Datenschutz', text: 'Bitte zustimmen', image: 'https://x.de/b.png' });
  });

  it('names the minimum app versions of the privacy action and file (decision 9)', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(
      changedAppConfigurationMinimums(
        request(stored, [{ ...first, onLeaveSlide: 'termsAndConditions' }, second])
      )
    ).toEqual(['2.3.0', '4.1.0']);
    expect(
      changedAppConfigurationMinimums(request(stored, [first, { ...second, contentName: 'agb' }]))
    ).toEqual(['2.3.0', '4.1.2']);
    // A stored privacy action that stays is no change.
    expect(
      changedAppConfigurationMinimums(request(stored, [{ ...first, text: 'x' }, second]))
    ).toEqual(['2.3.0']);
  });

  it('applies no minimum to a removed key, so older apps can drop the privacy action (review #2602)', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(
      changedAppConfigurationMinimums(
        request(stored, [first, { ...second, onLeaveSlide: undefined, contentName: undefined }])
      )
    ).toEqual(['2.3.0']);
  });

  it('treats a foreign change to the list as a conflict of the whole list', () => {
    const current = JSON.stringify([welcome, { ...privacy, extra: true }]);
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(
      reconcileAppConfiguration(current, read(current), 'new', request(stored, [second, first]))
    ).toEqual({ status: 'review', conflicts: ['introSlides'] });
  });
});

describe('Slides the app drops (general, decision 7)', () => {
  it('names the reasons like the app validator', () => {
    expect(introSlides.problems({ title: 'x', text: 'y', image: 'z' })).toEqual([]);
    expect(introSlides.problems({ title: 'x', onLeaveSlide: 'camera' })).toEqual([
      'missingText',
      'missingImage',
      'unknownAction',
    ]);
    // The app accepts empty texts as long as they are texts.
    expect(introSlides.problems({ title: '', text: '', image: '' })).toEqual([]);
  });
});

describe('Server limits of changed slides (review #2181)', () => {
  it('refuses overlong texts and a privacy file name with control characters', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(save(stored, [{ ...first, title: 'x'.repeat(201) }, second])).toMatchObject({
      status: 'invalid',
      errors: [{ item: { index: 0, key: 'title' }, code: 'invalidValue' }],
    });
    expect(save(stored, [{ ...first, text: 'x'.repeat(2001) }, second])).toMatchObject({
      status: 'invalid',
      errors: [{ item: { index: 0, key: 'text' }, code: 'invalidValue' }],
    });
    for (const contentName of ['daten\nschutz', 'x'.repeat(256)])
      expect(save(stored, [first, { ...second, contentName }])).toMatchObject({
        status: 'invalid',
        errors: [{ item: { index: 1, key: 'contentName' }, code: 'invalidValue' }],
      });
  });

  it('accepts every page name the Mainserver lists, also outside the studio name rule (review #2602)', () => {
    const [first, second] = edit(stored) as [Slide, Slide];
    expect(save(stored, [first, { ...second, contentName: 'Datenschutz 2024' }])).toMatchObject({
      status: 'ready',
    });
  });
});
