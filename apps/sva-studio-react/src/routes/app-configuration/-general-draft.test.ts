import { describe, expect, it } from 'vitest';
import type { AppConfigurationFields } from '@sva/sva-mainserver';

import {
  conflictRows,
  pageErrors,
  settingsModule,
  valuesLostBySwitchOff,
  type SettingsDraft,
} from './-general-draft';
import { introModule, moveSlide, withAction, type Slide } from './-general-intro-draft';

const on = (extra: object = {}) =>
  ({
    locationService: { state: 'value', value: true, unknownContent: false, fingerprint: 'f' },
    alternativeLocation: { state: 'missing' },
    locationDefaultPosition: { state: 'value', value: { lat: 52.1, lng: 13.2 } },
    onboarding: { state: 'missing' },
    ...extra,
  }) as AppConfigurationFields;
const settings = (fields: AppConfigurationFields, edit: Partial<SettingsDraft>) => {
  const initial = settingsModule.initialDraft(fields);
  return settingsModule.changesOf({ ...initial, ...edit }, initial, fields);
};
const errorsOf = (fields: AppConfigurationFields, edit: Partial<SettingsDraft>) => {
  const initial = settingsModule.initialDraft(fields);
  return pageErrors({ draft: { ...initial, ...edit }, initial }, undefined, []);
};

describe('Location settings draft (general, decisions 3 and 5)', () => {
  it('shows missing, null and false as off and switches on with one change', () => {
    for (const locationService of [
      { state: 'missing' },
      { state: 'null' },
      { state: 'value', value: false },
    ])
      expect(settingsModule.initialDraft(on({ locationService })).location).toBe(false);
    expect(settings(on({ locationService: { state: 'missing' } }), { location: true })).toEqual({
      locationService: { set: true },
    });
  });

  it('switches off without sending subfields, even edited ones', () => {
    expect(settings(on(), { location: false, alternative: false, latitude: '50' })).toEqual({
      locationService: { set: false },
    });
  });

  it('treats the app default of the alternative location as no change', () => {
    expect(settings(on(), { alternative: true })).toEqual({});
    expect(settings(on(), { alternative: false })).toEqual({
      alternativeLocation: { set: false },
    });
  });

  it('saves the fallback location only as a valid pair, with decimal commas', () => {
    expect(settings(on(), { latitude: '-33,5', longitude: '151.25' })).toEqual({
      locationDefaultPosition: { set: { lat: -33.5, lng: 151.25 } },
    });
    expect(settings(on(), { latitude: '', longitude: '' })).toEqual({
      locationDefaultPosition: { remove: true },
    });
    expect(settings(on(), { longitude: '' })).toEqual({});
  });

  it('marks each wrong coordinate (Figma frame 05)', () => {
    expect(Object.keys(errorsOf(on(), { latitude: '95' }))).toEqual([
      'locationDefaultPosition.lat',
    ]);
    expect(Object.keys(errorsOf(on(), { longitude: '' }))).toEqual(['locationDefaultPosition.lng']);
    expect(Object.keys(errorsOf(on(), { latitude: '0' }))).toEqual(['locationDefaultPosition.lat']);
    // An unchanged stored pair is never checked, and off hides the fields.
    expect(errorsOf(on(), {})).toEqual({});
    expect(errorsOf(on(), { location: false, latitude: '95' })).toEqual({});
  });

  it('accepts only plain decimal numbers as coordinates (review #2602)', () => {
    for (const latitude of ['0x10', '1e1', '1_0', '+-5', '5.'])
      expect(Object.keys(errorsOf(on(), { latitude }))).toEqual(['locationDefaultPosition.lat']);
    for (const latitude of ['0x10', '1e1']) expect(settings(on(), { latitude })).toEqual({});
    expect(settings(on(), { latitude: ' +52.5 ' })).toEqual({
      locationDefaultPosition: { set: { lat: 52.5, lng: 13.2 } },
    });
  });

  it('treats the stored value with a decimal comma as no change (review #2602)', () => {
    const initial = settingsModule.initialDraft(on());
    const draft = { ...initial, latitude: '52,1', longitude: '13.20' };
    expect(settingsModule.changesOf(draft, initial, on())).toEqual({});
    expect(settingsModule.isDirty?.(draft, initial)).toBe(false);
  });

  it('shows only the range error while the other coordinate is empty (Figma frame 05)', () => {
    expect(Object.keys(errorsOf(on(), { latitude: '95', longitude: '' }))).toEqual([
      'locationDefaultPosition.lat',
    ]);
    expect(Object.keys(errorsOf(on(), { latitude: '53', longitude: '' }))).toEqual([
      'locationDefaultPosition.lng',
    ]);
  });

  it('names the known values that switching off drops', () => {
    expect(valuesLostBySwitchOff(on())).toHaveLength(1);
    expect(valuesLostBySwitchOff(on({ locationDefaultPosition: { state: 'missing' } }))).toEqual(
      []
    );
  });

  it('changes the intro switch only away from its app default off', () => {
    expect(settings(on(), { onboarding: false })).toEqual({});
    expect(settings(on(), { onboarding: true })).toEqual({ onboarding: { set: true } });
  });
});

describe('Intro slides draft (general, decision 7)', () => {
  const fields = {
    introSlides: {
      state: 'value',
      value: [
        { origin: 0, fingerprint: 'a', title: 'A', text: 'x', image: 'https://x.de/a.png' },
        {
          origin: 1,
          fingerprint: 'b',
          title: 'B',
          text: 'y',
          image: 'https://x.de/b.png',
          onLeaveSlide: 'termsAndConditions',
          contentName: 'datenschutz',
        },
      ],
    },
  } as AppConfigurationFields;
  const initial = introModule.initialDraft(fields);
  const [first, second] = initial.slides as [Slide, Slide];

  it('sends nothing for the loaded slides and the whole list after a move', () => {
    expect(introModule.changesOf(initial, initial, fields)).toEqual({});
    const moved = { slides: moveSlide(initial.slides, second.uid, -1) };
    expect(introModule.changesOf(moved, initial, fields)).toEqual({
      introSlides: {
        set: [expect.objectContaining({ origin: 1 }), expect.objectContaining({ origin: 0 })],
      },
    });
  });

  it('keeps a slide in place at the ends of the list', () => {
    expect(moveSlide(initial.slides, first.uid, -1).map((slide) => slide.uid)).toEqual([
      first.uid,
      second.uid,
    ]);
  });

  it('drops the privacy file with another action', () => {
    expect(withAction(second, 'locationService')).toMatchObject({
      onLeaveSlide: 'locationService',
      contentName: undefined,
    });
    expect(withAction(second, 'termsAndConditions').contentName).toBe('datenschutz');
  });

  it('marks a changed slide without image at that slide', () => {
    const draft = { slides: [{ ...first, image: '' }, second] };
    expect(
      Object.keys(
        pageErrors(
          { draft: settingsModule.initialDraft(on()), initial: settingsModule.initialDraft(on()) },
          { draft, fields },
          []
        )
      )
    ).toEqual([`${first.uid}.image`]);
  });

  it('names why an image address is refused, like the other address fields (review #2602)', () => {
    const initial = settingsModule.initialDraft(on());
    const errorOf = (image: string) =>
      pageErrors(
        { draft: initial, initial },
        { draft: { slides: [{ ...first, image }, second] }, fields },
        []
      )[`${first.uid}.image`];
    expect(errorOf('https://x.de/a b.png')).toBe(
      'Die Adresse darf keine Leerzeichen, Steuerzeichen oder umgekehrten Schrägstriche (\\) enthalten.'
    );
    expect(errorOf('https://nutzer:pw@x.de/a.png')).toBe(
      'Die Adresse darf keinen Benutzernamen und kein Passwort enthalten.'
    );
    expect(errorOf('http://x.de/a.png')).toMatch(/^Die Adresse muss mit https:\/\/ beginnen/);
  });
});

describe('Conflict row of the location group (browser check)', () => {
  const loaded = on({ alternativeLocation: { state: 'value', value: true } });
  const review = (current: AppConfigurationFields) =>
    ({ document: { fields: current }, conflicts: ['locationDefaultPosition'] }) as never;
  const changes = { locationDefaultPosition: { set: { lat: 50, lng: 13.2 } } };

  it('names other location fields the Mainserver changed', () => {
    const current = {
      ...loaded,
      alternativeLocation: { state: 'value', value: false },
    } as AppConfigurationFields;
    const [row] = conflictRows(
      { settings: review(current) },
      { settings: loaded, intro: undefined },
      changes,
      []
    );
    expect(row?.mainserver).toContain('Alternative Standortwahl anbieten: Aus');
    expect(row?.fields).toEqual(['alternativeLocation', 'locationDefaultPosition']);
    // „Meine Änderung“ restores the loaded value of the unedited field (decision 35).
    expect(row?.mine).toContain('Alternative Standortwahl anbieten: An');
  });

  it('shows the Mainserver value for a loaded value the save cannot restore (decision 35)', () => {
    const broken = on({ locationDefaultPosition: { state: 'value', value: { lat: 0, lng: 0 } } });
    const current = {
      ...broken,
      locationDefaultPosition: { state: 'value', value: { lat: 48, lng: 11 } },
    } as AppConfigurationFields;
    const [row] = conflictRows(
      { settings: { document: { fields: current }, conflicts: ['alternativeLocation'] } as never },
      { settings: broken, intro: undefined },
      { alternativeLocation: { set: false } },
      []
    );
    expect(row?.mine).toContain('Breitengrad 48');
    expect(row?.loaded).toContain('Breitengrad 0');
  });

  it('shows a Mainserver value the studio cannot read as kept, like the save (code review)', () => {
    const current = {
      ...loaded,
      locationDefaultPosition: { state: 'unsupported' },
    } as AppConfigurationFields;
    const [row] = conflictRows(
      { settings: { document: { fields: current }, conflicts: ['alternativeLocation'] } as never },
      { settings: loaded, intro: undefined },
      { alternativeLocation: { set: false } },
      []
    );
    expect(row?.fields).toEqual(['locationDefaultPosition', 'alternativeLocation']);
    const part = (text: string | undefined) =>
      text?.split('; ').find((value) => value.startsWith('Ersatzstandort'));
    expect(part(row?.mine)).toBe(part(row?.mainserver));
    expect(row?.mine).not.toContain('52.1');
  });

  it('shows no values below a switch the editor turns off (decision 35)', () => {
    const current = {
      ...loaded,
      locationDefaultPosition: { state: 'value', value: { lat: 48, lng: 11 } },
    } as AppConfigurationFields;
    const [row] = conflictRows(
      { settings: { document: { fields: current }, conflicts: ['locationService'] } as never },
      { settings: loaded, intro: undefined },
      { locationService: { set: false } },
      []
    );
    expect(row?.fields).toEqual(['locationDefaultPosition', 'locationService']);
    expect(row?.mine).not.toContain('52.1');
    expect(row?.mine).toContain('Aus');
  });

  it('says so when only keys the studio does not know changed', () => {
    const current = {
      ...loaded,
      locationService: { state: 'value', value: true, unknownContent: true, fingerprint: 'other' },
    } as AppConfigurationFields;
    const [row] = conflictRows(
      { settings: review(current) },
      { settings: loaded, intro: undefined },
      changes,
      []
    );
    expect(row?.help).toBe(
      'Im Mainserver wurden weitere Standort-Angaben geändert, die das Studio nicht anzeigt.'
    );
  });
});
