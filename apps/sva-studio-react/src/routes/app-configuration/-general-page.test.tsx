import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModulesArea } from './-app-versions';
import { AppGeneralPage } from './-general-page';
import {
  pageState as state,
  resetPageState,
  versionRecord as record,
} from '../../test/app-configuration-page-harness';

vi.mock(
  '@tanstack/react-start',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.reactStart
);
vi.mock(
  '@tanstack/react-router',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.reactRouter
);
vi.mock(
  '../../lib/app-configuration-sync-api',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.syncApi
);
vi.mock(
  '../../providers/auth-provider',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.auth
);
vi.mock(
  '../../hooks/use-organization-context',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.organization
);
vi.mock(
  '../../providers/effective-access-provider',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.access
);
vi.mock(
  '../../routing/content-editor-leave-boundary',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.leaveBoundary
);

// OpenSpec `add-app-general-configuration`, tasks 4.2, 4.3 and 4.6.
const value = (stored: unknown) => ({ state: 'value', value: stored });
const missing = { state: 'missing' };
const switchOn = (unknownContent = false) => ({
  state: 'value',
  value: true,
  unknownContent,
  fingerprint: 'f',
});
const settings = (fields: object = {}) => ({
  locationService: switchOn(),
  alternativeLocation: value(true),
  locationDefaultPosition: value({ lat: 52.1, lng: 13.2 }),
  onboarding: value(true),
  ...fields,
});
const welcome = {
  origin: 0,
  fingerprint: 'a',
  title: 'Willkommen',
  text: 'Hallo',
  image: 'https://x.de/willkommen.png',
};
const privacy = {
  origin: 1,
  fingerprint: 'b',
  title: 'Datenschutz',
  text: 'Bitte zustimmen',
  image: 'https://x.de/datenschutz.png',
  onLeaveSlide: 'termsAndConditions',
  contentName: 'datenschutz',
};
const documentOf = (id: string, fields: object) => ({
  ...state.records.find((entry) => entry.id === id),
  canCopy: false,
  revision: `r${id}`,
  fields,
});
const showSettings = (fields: object = {}) => {
  state.documents['3'] = documentOf('3', settings(fields));
};
const showSlides = (slides: object[]) => {
  state.documents['7'] = documentOf('7', { introSlides: value(slides) });
};

const renderPage = () =>
  render(
    <AppModulesArea>
      <AppGeneralPage />
    </AppModulesArea>
  );
const tab = async (name: string) => {
  fireEvent.click(await screen.findByRole('tab', { name: new RegExp(`^${name}`) }));
  return within(screen.getByRole('tabpanel', { name: new RegExp(`^${name}`) }));
};
const locationSwitch = (panel: ReturnType<typeof within>) =>
  panel.getByRole('switch', { name: 'Standortfunktionen der App' });
const saveButton = () => screen.queryByRole('button', { name: 'Einstellungen speichern' });
const sent = () => state.savePage.mock.calls.at(-1)?.[0]?.data;
const save = async () => {
  fireEvent.click(saveButton() as HTMLElement);
  await waitFor(() => expect(state.savePage).toHaveBeenCalled());
};
const savedAll = (...ids: string[]) =>
  state.savePage.mockImplementation(async ({ data }) => ({
    ok: true,
    data: {
      documents: ids.map((id) => ({
        id,
        result: {
          status: 'saved',
          document: {
            ...(state.documents[id] as object),
            revision: 'next',
            fields: (data.saves.find((entry: { id: string }) => entry.id === id) ?? {}).baseline,
          },
        },
      })),
    },
  }));
const openSlide = async (name: RegExp) => {
  const panel = await tab('Intro');
  fireEvent.click(await panel.findByRole('button', { name }));
  return within(panel.getByRole('region', { name }));
};

beforeEach(() => {
  resetPageState({
    pathname: '/app-configuration/general',
    records: [record('3', '5.0.0'), record('7', '5.0.0', 'appIntroSlides')],
    documentFor: (id) =>
      id === '7'
        ? documentOf('7', { introSlides: value([welcome, privacy]) })
        : documentOf(id, settings()),
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Allgemein: page', () => {
  it('opens with the tabs „Standort“ and „Intro“ and writes nothing while loading', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Allgemein' })).toBeTruthy();
    expect(await screen.findByRole('tab', { name: /^Standort/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Intro/ })).toBeTruthy();
    expect(state.savePage).not.toHaveBeenCalled();
  });

  it('greys out every field and offers no save without the update right', async () => {
    state.canWrite = false;
    renderPage();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Allgemein ansehen' })
    ).toBeTruthy();
    const panel = await tab('Standort');
    expect(locationSwitch(panel)).toHaveProperty('disabled', true);
    expect(saveButton()).toBeNull();
  });
});

describe('Allgemein: Standort', () => {
  it('hides the subfields while off and names „Mein Standort“ by the stored state (frame 06)', async () => {
    showSettings({ locationService: value(false) });
    renderPage();
    const panel = await tab('Standort');
    expect(locationSwitch(panel).getAttribute('aria-checked')).toBe('false');
    expect(panel.getByText(/Im Mängelmelder fehlt „Mein Standort“/)).toBeTruthy();
    expect(panel.queryByRole('switch', { name: 'Alternative Standortwahl anbieten' })).toBeNull();
    cleanup();
    showSettings({ locationService: missing });
    renderPage();
    expect(
      (await tab('Standort')).getByText(/Im Mängelmelder bleibt „Mein Standort“ sichtbar/)
    ).toBeTruthy();
  });

  it('switches on and saves only globalSettings with the lead variant', async () => {
    showSettings({
      locationService: missing,
      alternativeLocation: missing,
      locationDefaultPosition: missing,
    });
    savedAll('3');
    renderPage();
    const panel = await tab('Standort');
    fireEvent.click(locationSwitch(panel));
    expect(panel.getByRole('switch', { name: 'Alternative Standortwahl anbieten' })).toBeTruthy();
    await save();
    expect(sent()).toMatchObject({
      leadId: '3',
      saves: [{ id: '3', changes: { locationService: { set: true } } }],
    });
    expect(sent().saves).toHaveLength(1);
  });

  it('asks before switching off and names the values that go (frame 05)', async () => {
    savedAll('3');
    renderPage();
    const panel = await tab('Standort');
    fireEvent.click(locationSwitch(panel));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Standortfunktionen ausschalten?',
    });
    expect(
      within(dialog).getByText(
        /Beim Speichern entfallen auch: Alternative Standortwahl und der Ersatzstandort\./
      )
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ausschalten' }));
    await save();
    expect(sent().saves[0].changes).toEqual({ locationService: { set: false } });
  });

  it('describes the state after saving when switching off: „Mein Standort“ goes (browser check)', async () => {
    showSettings({ alternativeLocation: missing, locationDefaultPosition: missing });
    renderPage();
    const panel = await tab('Standort');
    fireEvent.click(locationSwitch(panel));
    expect(panel.getByText(/Im Mängelmelder fehlt „Mein Standort“/)).toBeTruthy();
    expect(panel.queryByText(/bleibt „Mein Standort“ sichtbar/)).toBeNull();
  });

  it('locks the switch while the object holds unknown keys (frame 07)', async () => {
    showSettings({ locationService: switchOn(true) });
    renderPage();
    const panel = await tab('Standort');
    expect(locationSwitch(panel)).toHaveProperty('disabled', true);
    expect(panel.getByText(/Das SVS-Team kann sie im Mainserver ausschalten/)).toBeTruthy();
  });

  it('requires both coordinates before saving (frame 05)', async () => {
    renderPage();
    const panel = await tab('Standort');
    fireEvent.change(panel.getByRole('textbox', { name: 'Ersatzstandort, Längengrad' }), {
      target: { value: '' },
    });
    expect(panel.getByText('Bitte auch den Längengrad angeben.')).toBeTruthy();
    expect(saveButton()).toBeNull();
    fireEvent.change(panel.getByRole('textbox', { name: 'Ersatzstandort, Breitengrad' }), {
      target: { value: '95' },
    });
    expect(panel.getByText('Der Breitengrad liegt zwischen -90 und 90.')).toBeTruthy();
    expect(
      screen.getByText(
        'Ungespeicherte Änderungen · Bitte den Ersatzstandort korrigieren, dann speichern.'
      )
    ).toBeTruthy();
  });
});

describe('Allgemein: Standort after a refused save (review #2602)', () => {
  it('shows a server refusal at its field and marks the tab', async () => {
    state.savePage.mockResolvedValue({
      ok: true,
      data: {
        documents: [
          {
            id: '3',
            result: {
              status: 'invalid',
              errors: [{ field: 'locationDefaultPosition', code: 'requiresEnabled' }],
            },
          },
        ],
      },
    });
    renderPage();
    const panel = await tab('Standort');
    fireEvent.change(panel.getByRole('textbox', { name: 'Ersatzstandort, Breitengrad' }), {
      target: { value: '53' },
    });
    await save();
    expect(
      await panel.findByText(
        'Diese Einstellung lässt sich nur bei eingeschalteten Standortfunktionen speichern.'
      )
    ).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Standort/ }).textContent).toMatch(/Fehler/);
    // The save bar does not ask to correct a coordinate that is right.
    expect(screen.queryByText(/Bitte den Ersatzstandort korrigieren/)).toBeNull();
  });

  it('shows a refusal of the switch at the switch', async () => {
    state.savePage.mockResolvedValue({
      ok: true,
      data: {
        documents: [
          {
            id: '3',
            result: {
              status: 'invalid',
              errors: [{ field: 'locationService', code: 'switchOffUnknownContent' }],
            },
          },
        ],
      },
    });
    renderPage();
    const panel = await tab('Standort');
    fireEvent.click(locationSwitch(panel));
    fireEvent.click(await screen.findByRole('button', { name: 'Ausschalten' }));
    await save();
    expect(
      await panel.findByText(/Ausschalten ist hier nicht möglich, weil die Einstellungen Angaben/)
    ).toBeTruthy();
    expect(locationSwitch(panel).getAttribute('aria-invalid')).toBe('true');
  });

  it('marks the tab while a coordinate is wrong', async () => {
    renderPage();
    const panel = await tab('Standort');
    fireEvent.change(panel.getByRole('textbox', { name: 'Ersatzstandort, Breitengrad' }), {
      target: { value: '95' },
    });
    expect(screen.getByRole('tab', { name: /^Standort/ }).textContent).toMatch(/Fehler/);
  });

  it('names a single lost value in the singular', async () => {
    showSettings({ alternativeLocation: missing });
    renderPage();
    const panel = await tab('Standort');
    fireEvent.click(locationSwitch(panel));
    expect(
      await screen.findByText(/Beim Speichern entfällt auch: der Ersatzstandort\./)
    ).toBeTruthy();
  });
});

describe('Allgemein: Intro', () => {
  it('lists the slides in file order and saves a move only in appIntroSlides', async () => {
    savedAll('7');
    renderPage();
    const panel = await tab('Intro');
    expect(await panel.findByRole('button', { name: /1 · Willkommen/ })).toBeTruthy();
    const slide = await openSlide(/2 · Datenschutz/);
    fireEvent.click(slide.getByRole('button', { name: 'Nach oben: 2 · Datenschutz' }));
    await save();
    expect(sent()).toMatchObject({ leadId: '3', saves: [{ id: '7' }] });
    expect(
      sent().saves[0].changes.introSlides.set.map((entry: { origin: number }) => entry.origin)
    ).toEqual([1, 0]);
  });

  it('keeps the keyboard focus on the slide after moving and removing it (WCAG 2.4.3)', async () => {
    renderPage();
    const slide = await openSlide(/2 · Datenschutz/);
    fireEvent.click(slide.getByRole('button', { name: 'Nach oben: 2 · Datenschutz' }));
    // At the top „Nach oben“ is disabled: the focus goes to „Nach unten“ of the moved slide.
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Nach unten: 1 · Datenschutz')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Folie entfernen: 1 · Datenschutz' }));
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^1 · Willkommen/));
  });

  it('marks a slide without image and blocks saving (scenario „Folie ohne Bild“)', async () => {
    renderPage();
    const slide = await openSlide(/1 · Willkommen/);
    fireEvent.click(slide.getByRole('button', { name: 'Festlegung entfernen' }));
    expect(slide.getByText('Bitte ein Bild wählen.')).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('keeps the keyboard focus in the image row after „Festlegung entfernen“ (review #2602)', async () => {
    renderPage();
    const slide = await openSlide(/1 · Willkommen/);
    const image = within(slide.getByRole('group', { name: 'Bild' }));
    fireEvent.click(image.getByRole('button', { name: 'Festlegung entfernen' }));
    expect(document.activeElement).toBe(image.getByRole('button', { name: 'Bild auswählen' }));
  });

  it('marks a slide without title', async () => {
    renderPage();
    const slide = await openSlide(/1 · Willkommen/);
    fireEvent.change(slide.getByRole('textbox', { name: 'Titel' }), { target: { value: '' } });
    expect(slide.getByText('Bitte einen Titel eingeben.')).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('badges a stored slide the app drops and keeps it (decision 7)', async () => {
    showSlides([{ ...welcome, onLeaveSlide: 'camera' }, privacy]);
    renderPage();
    // The badge shows on the closed slide already.
    const panel = await tab('Intro');
    expect(
      within(await panel.findByRole('button', { name: /1 · Willkommen/ })).getByText(
        'Wird in der App nicht angezeigt'
      )
    ).toBeTruthy();
    const slide = await openSlide(/1 · Willkommen/);
    expect(slide.getByText('Wird in der App nicht angezeigt')).toBeTruthy();
    expect(slide.getByText('Die Aktion beim Weiterblättern kennt die App nicht.')).toBeTruthy();
  });

  it('offers the privacy file from the HTML pages only with the privacy action', async () => {
    state.htmlPages.mockResolvedValue({ ok: true, data: ['agb', 'datenschutz'] });
    renderPage();
    const slide = await openSlide(/2 · Datenschutz/);
    const file = await slide.findByRole('combobox', { name: 'Datenschutz-Datei' });
    await waitFor(() =>
      expect(
        within(file)
          .getAllByRole('option')
          .map((option) => option.textContent)
      ).toEqual(['Keine Datei gewählt', 'agb', 'datenschutz'])
    );
    fireEvent.change(slide.getByRole('combobox', { name: 'Beim Weiterblättern' }), {
      target: { value: 'locationService' },
    });
    expect(slide.queryByRole('combobox', { name: 'Datenschutz-Datei' })).toBeNull();
    expect(slide.getByText(/Auf der letzten Folie führt die App keine Aktion aus/)).toBeTruthy();
  });

  it('shows the missing-file hint instead of slides and keeps the intro switch', async () => {
    state.records = [record('3', '5.0.0')];
    renderPage();
    const panel = await tab('Intro');
    expect(
      await panel.findByText(
        'Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.'
      )
    ).toBeTruthy();
    expect(panel.getByRole('switch', { name: 'Intro beim ersten Start zeigen' })).toBeTruthy();
  });

  it('names an unreadable slide file as unreadable, not as missing (review #2602)', async () => {
    state.documents['7'] = { ...documentOf('7', {}), fields: null };
    renderPage();
    const panel = await tab('Intro');
    expect(await panel.findByText(/enthält keine Liste von Folien/)).toBeTruthy();
    expect(panel.queryByText(/legt sie im Mainserver an/)).toBeNull();
  });

  it('keeps the focus in the list after removing the last slide (review #2602)', async () => {
    showSlides([welcome]);
    renderPage();
    const slide = await openSlide(/1 · Willkommen/);
    fireEvent.click(slide.getByRole('button', { name: 'Folie entfernen: 1 · Willkommen' }));
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe(
        'Keine Folien. Die App überspringt das Intro.'
      )
    );
  });

  it('keeps the open slide open after saving a move (review #2602)', async () => {
    state.savePage.mockResolvedValue({
      ok: true,
      data: {
        documents: [
          {
            id: '7',
            result: {
              status: 'saved',
              document: documentOf('7', {
                introSlides: value([
                  { ...privacy, origin: 0 },
                  { ...welcome, origin: 1 },
                ]),
              }),
            },
          },
        ],
      },
    });
    renderPage();
    const slide = await openSlide(/2 · Datenschutz/);
    fireEvent.click(slide.getByRole('button', { name: 'Nach oben: 2 · Datenschutz' }));
    await save();
    await waitFor(() => expect(saveButton()).toBeNull());
    expect(screen.getByRole('region', { name: /1 · Datenschutz/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /2 · Willkommen/ })).toBeNull();
  });

  it('names the limits of title and text in their help texts (Carsten, #2602)', async () => {
    renderPage();
    const slide = await openSlide(/1 · Willkommen/);
    expect(
      slide.getByText('Pflicht. Ohne Titel zeigt die App die Folie nicht. Höchstens 200 Zeichen.')
    ).toBeTruthy();
    expect(slide.getByText('Pflicht. Höchstens 2000 Zeichen.')).toBeTruthy();
  });

  it('says why an image address or a long text cannot be saved (review #2602)', async () => {
    renderPage();
    const slide = await openSlide(/1 · Willkommen/);
    fireEvent.change(slide.getByRole('textbox', { name: 'Titel' }), {
      target: { value: 'x'.repeat(201) },
    });
    expect(slide.getByText('Der Titel darf höchstens 200 Zeichen lang sein.')).toBeTruthy();
    fireEvent.change(slide.getByRole('textbox', { name: 'Text' }), {
      target: { value: 'x'.repeat(2001) },
    });
    expect(slide.getByText('Der Text darf höchstens 2000 Zeichen lang sein.')).toBeTruthy();
  });

  it('names each document when only one of them was saved (contract, decision 11)', async () => {
    state.savePage.mockResolvedValue({
      ok: true,
      data: {
        documents: [
          {
            id: '3',
            result: {
              status: 'saved',
              document: documentOf('3', settings({ onboarding: value(false) })),
            },
          },
          { id: '7', result: { status: 'unconfirmed' } },
        ],
      },
    });
    renderPage();
    const panel = await tab('Intro');
    fireEvent.click(panel.getByRole('switch', { name: 'Intro beim ersten Start zeigen' }));
    const slide = await openSlide(/1 · Willkommen/);
    fireEvent.change(slide.getByRole('textbox', { name: 'Titel' }), { target: { value: 'Hallo' } });
    await save();
    expect(sent().saves.map((entry: { id: string }) => entry.id)).toEqual(['3', '7']);
    expect(await screen.findByText(/Folien \(appIntroSlides\): Ausgang ungeklärt/)).toBeTruthy();
    // Part of it was saved; saving again reconciles with the current state, no reload needed.
    expect(screen.getByText('Nicht vollständig gespeichert')).toBeTruthy();
    expect(screen.getByText(/Erneutes Speichern gleicht mit dem aktuellen Stand ab/)).toBeTruthy();
    expect(
      screen.getByText(/Standort und Intro-Schalter \(globalSettings\): gespeichert/)
    ).toBeTruthy();
  });
});

describe('Allgemein: conflicts in both documents (review #2602)', () => {
  beforeEach(() => {
    showSettings();
    showSlides([welcome, privacy]);
  });
  const reviewOf = (id: string, revision: string, conflicts: string[], fields: object) => ({
    id,
    // Built before the records are set: id, name and version come with the document itself.
    result: {
      status: 'review',
      conflicts,
      document: {
        ...documentOf(id, fields),
        id,
        name: id === '7' ? 'appIntroSlides' : 'globalSettings',
        version: '5.0.0',
        revision,
      },
    },
  });
  const settingsReview = reviewOf('3', 'g2', ['onboarding'], settings({ onboarding: missing }));
  // In a projection, `origin` is the index in the stored list.
  const slidesReview = reviewOf('7', 's2', ['introSlides'], {
    introSlides: value([{ ...privacy, origin: 0 }]),
  });
  const unprocessed = (id: string) => ({ id, result: { status: 'unprocessed' } });
  const answer = (...documents: object[]) => ({ ok: true, data: { documents } });
  const editBoth = async () => {
    const panel = await tab('Intro');
    fireEvent.click(panel.getByRole('switch', { name: 'Intro beim ersten Start zeigen' }));
    const slide = await openSlide(/1 · Willkommen/);
    fireEvent.change(slide.getByRole('textbox', { name: 'Titel' }), { target: { value: 'Neu' } });
  };
  const decide = (field: RegExp, choice: string) =>
    fireEvent.change(screen.getByRole('combobox', { name: field }), {
      target: { value: choice },
    });
  const confirm = async () => {
    const calls = state.savePage.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Abgleich bestätigen' }));
    await waitFor(() => expect(state.savePage.mock.calls.length).toBe(calls + 1));
  };
  const reviewed = () =>
    sent().saves.map(({ id, reviewedRevision, choices }: Record<string, unknown>) => ({
      id,
      reviewedRevision,
      choices,
    }));

  it('keeps the decision of one document while the other one is reviewed', async () => {
    state.savePage
      .mockResolvedValueOnce(answer(settingsReview, unprocessed('7')))
      .mockResolvedValueOnce(answer(unprocessed('3'), slidesReview));
    renderPage();
    await editBoth();
    await save();
    decide(/^Intro beim ersten Start zeigen: welcher Stand gilt/, 'studio');
    await confirm();
    expect(reviewed()).toEqual([
      { id: '3', reviewedRevision: 'g2', choices: { onboarding: 'studio' } },
      { id: '7', reviewedRevision: undefined, choices: undefined },
    ]);
    // The earlier decision stays visible next to the new conflict.
    expect(
      (
        screen.getByRole('combobox', {
          name: /^Intro beim ersten Start zeigen: welcher Stand gilt/,
        }) as HTMLSelectElement
      ).value
    ).toBe('studio');
    decide(/^Folien: welcher Stand gilt/, 'mainserver');
    savedAll('3', '7');
    await confirm();
    expect(reviewed()).toEqual([
      { id: '3', reviewedRevision: 'g2', choices: { onboarding: 'studio' } },
      { id: '7', reviewedRevision: 's2', choices: { introSlides: 'mainserver' } },
    ]);
    expect(await screen.findByText(/^Gespeichert für App ab 5.0.0/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abgleich bestätigen' })).toBeNull();
  });

  it('shows the conflicts of both documents at once and sends each its own decision', async () => {
    state.savePage.mockResolvedValueOnce(answer(settingsReview, slidesReview));
    renderPage();
    await editBoth();
    await save();
    decide(/^Intro beim ersten Start zeigen: welcher Stand gilt/, 'mainserver');
    const confirmButton = screen.getByRole('button', { name: 'Abgleich bestätigen' });
    // One conflict is still open: nothing is sent.
    expect(confirmButton).toHaveProperty('disabled', true);
    decide(/^Folien: welcher Stand gilt/, 'mainserver');
    savedAll('3', '7');
    await confirm();
    expect(reviewed()).toEqual([
      { id: '3', reviewedRevision: 'g2', choices: { onboarding: 'mainserver' } },
      { id: '7', reviewedRevision: 's2', choices: { introSlides: 'mainserver' } },
    ]);
  });

  it('drops only the review of a file whose changes are all undone', async () => {
    state.savePage.mockResolvedValueOnce(answer(settingsReview, slidesReview));
    renderPage();
    await editBoth();
    await save();
    decide(/^Intro beim ersten Start zeigen: welcher Stand gilt/, 'studio');
    const panel = within(screen.getByRole('tabpanel', { name: /^Intro/ }));
    fireEvent.change(panel.getByRole('textbox', { name: 'Titel' }), {
      target: { value: 'Willkommen' },
    });
    await waitFor(() =>
      expect(screen.queryByRole('combobox', { name: /^Folien: welcher Stand gilt/ })).toBeNull()
    );
    // The slides now show the Mainserver state; the other decision stays.
    expect(await panel.findByRole('button', { name: /^1 · Datenschutz/ })).toBeTruthy();
    expect(
      (
        screen.getByRole('combobox', {
          name: /^Intro beim ersten Start zeigen: welcher Stand gilt/,
        }) as HTMLSelectElement
      ).value
    ).toBe('studio');
    savedAll('3');
    await confirm();
    expect(reviewed()).toEqual([
      { id: '3', reviewedRevision: 'g2', choices: { onboarding: 'studio' } },
    ]);
  });

  it('sends the decision on the location group only with globalSettings', async () => {
    const locationReview = reviewOf(
      '3',
      'g2',
      ['alternativeLocation'],
      settings({ locationDefaultPosition: value({ lat: 50, lng: 10 }) })
    );
    state.savePage.mockResolvedValueOnce(answer(locationReview, slidesReview));
    renderPage();
    const location = await tab('Standort');
    fireEvent.click(location.getByRole('switch', { name: 'Alternative Standortwahl anbieten' }));
    const slide = await openSlide(/1 · Willkommen/);
    fireEvent.change(slide.getByRole('textbox', { name: 'Titel' }), { target: { value: 'Neu' } });
    await save();
    decide(/^Standort: welcher Stand gilt/, 'studio');
    decide(/^Folien: welcher Stand gilt/, 'mainserver');
    savedAll('3', '7');
    await confirm();
    expect(reviewed()).toEqual([
      {
        id: '3',
        reviewedRevision: 'g2',
        choices: { alternativeLocation: 'studio', locationDefaultPosition: 'studio' },
      },
      { id: '7', reviewedRevision: 's2', choices: { introSlides: 'mainserver' } },
    ]);
  });
});
