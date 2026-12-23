import { describe, expect, it, vi } from 'vitest';

vi.mock('@sva/server-runtime', () => ({
  fetchPublicHttps: vi.fn(),
  createSdkLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import type { AppConfigurationSave } from '../../app-configuration.js';
import { readAppConfigurationFields } from '../app-configuration-projection.js';
import { createAppConfigurationService } from './service-app-configuration.js';

/** Several documents in one save (contract, decision 11; general, decision 8). */
type Stored = {
  id: string;
  name: string;
  version: string | null;
  content: string;
  revision: string;
};
const settings = JSON.stringify({ settings: { onboarding: false } });
const slides = JSON.stringify([{ title: 'A', text: 'B', image: 'https://x.de/a.png' }]);
const lead: Stored = {
  id: '1',
  name: 'globalSettings',
  version: null,
  content: settings,
  revision: 'g1',
};
const intro: Stored = {
  id: '2',
  name: 'appIntroSlides',
  version: null,
  content: slides,
  revision: 'i1',
};

const connection = { instanceId: 'sandbox', keycloakSubject: 'user' };
const access = { allFiles: false, documents: ['globalSettings', 'appIntroSlides'] };

/** A Mainserver double: list, read by id and a revision-guarded write that the readback reflects. */
const mainserver = (records: Stored[], options: { failWrite?: string } = {}) => {
  const store = new Map(records.map((record) => [record.id, { ...record }]));
  const execute = vi.fn(
    async (operation: { operationName: string; variables?: Record<string, string> }) => {
      const { operationName, variables = {} } = operation;
      if (operationName === 'SvaMainserverStaticJsonOverview')
        return {
          staticContents: [...store.values()].map(({ id, name, version }) => ({
            id,
            name,
            version,
            updatedAt: '2026-12-21',
          })),
        };
      const entry = variables.id ? store.get(variables.id) : undefined;
      if (operationName === 'SvaMainserverStaticJsonById')
        return { staticContent: entry ? { ...entry, updatedAt: '2026-12-21' } : null };
      if (operationName === 'SvaMainserverUpdateStaticJson') {
        if (!entry || options.failWrite === entry.id) throw new Error('write failed');
        entry.content = variables.content as string;
        entry.revision = `${entry.revision}+`;
        return { createOrUpdateStaticContent: { id: entry.id } };
      }
      throw new Error(`unexpected ${operationName}`);
    }
  );
  const service = createAppConfigurationService({
    executeGraphqlWithConfig: execute as never,
    loadValidatedInstanceConfig: vi.fn().mockResolvedValue({}),
  });
  const writes = () =>
    execute.mock.calls
      .map(([operation]) => operation)
      .filter(({ operationName }) => operationName === 'SvaMainserverUpdateStaticJson')
      .map(({ variables }) => variables?.id);
  return { service, store, writes };
};

const saveOf = (record: Stored, changes: AppConfigurationSave['changes']): AppConfigurationSave => {
  const document = record.name === 'globalSettings' ? 'globalSettings' : 'appIntroSlides';
  return {
    id: record.id,
    baselineRevision: record.revision,
    baseline: readAppConfigurationFields(record.content, document) ?? {},
    changes,
  };
};
const introChange = {
  introSlides: { set: [{ origin: 0, title: 'Neu', text: 'B', image: 'https://x.de/a.png' }] },
};
const statuses = (result: { documents: { id: string; result: { status: string } }[] }) =>
  result.documents.map(({ id, result: { status } }) => [id, status]);

describe('Saving a page with several documents', () => {
  it('saves a follow document only together with its lead', async () => {
    const { service, writes } = mainserver([lead, intro]);
    expect(
      await service.saveAppConfiguration(connection, saveOf(intro, introChange), access)
    ).toEqual({ status: 'rejected', reason: 'foreignDocument' });
    expect(writes()).toEqual([]);
  });

  it('writes the lead first, then the follow document, each confirmed by a readback', async () => {
    const { service, writes, store } = mainserver([lead, intro]);
    const result = await service.saveAppConfigurationPage(
      connection,
      {
        leadId: '1',
        saves: [saveOf(intro, introChange), saveOf(lead, { onboarding: { set: true } })],
      },
      access
    );
    expect(statuses(result)).toEqual([
      ['1', 'saved'],
      ['2', 'saved'],
    ]);
    expect(writes()).toEqual(['1', '2']);
    expect(JSON.parse(store.get('2')?.content ?? '')[0].title).toBe('Neu');
  });

  it('writes only the changed document', async () => {
    const { service, writes } = mainserver([lead, intro]);
    const result = await service.saveAppConfigurationPage(
      connection,
      { leadId: '1', saves: [saveOf(intro, introChange)] },
      access
    );
    expect(statuses(result)).toEqual([['2', 'saved']]);
    expect(writes()).toEqual(['2']);
  });

  it('checks every document before the first write and stops all writes on a conflict', async () => {
    const { service, writes, store } = mainserver([lead, intro]);
    const loaded = saveOf(intro, introChange);
    const current = store.get('2');
    if (current) {
      current.content = JSON.stringify([
        { title: 'Fremd', text: 'B', image: 'https://x.de/a.png' },
      ]);
      current.revision = 'i2';
    }
    const result = await service.saveAppConfigurationPage(
      connection,
      { leadId: '1', saves: [saveOf(lead, { onboarding: { set: true } }), loaded] },
      access
    );
    expect(statuses(result)).toEqual([
      ['1', 'unprocessed'],
      ['2', 'review'],
    ]);
    expect(writes()).toEqual([]);
  });

  it('reports the conflicts of every document in one answer (review #2602)', async () => {
    const { service, writes, store } = mainserver([lead, intro]);
    const leadSave = saveOf(lead, { onboarding: { set: true } });
    const introSave = saveOf(intro, introChange);
    const foreign = {
      '1': JSON.stringify({ settings: { other: 1 } }),
      '2': JSON.stringify([{ title: 'Fremd', text: 'B', image: 'https://x.de/a.png' }]),
    };
    for (const [id, content] of Object.entries(foreign)) {
      const current = store.get(id);
      if (current) Object.assign(current, { content, revision: `${current.revision}x` });
    }
    const result = await service.saveAppConfigurationPage(
      connection,
      { leadId: '1', saves: [leadSave, introSave] },
      access
    );
    expect(statuses(result)).toEqual([
      ['1', 'review'],
      ['2', 'review'],
    ]);
    expect(writes()).toEqual([]);
    // Both decisions in the next save: each document carries its own revision and choices.
    const reviewed = result.documents.map(({ result: answer }) =>
      answer.status === 'review' ? answer.document.revision : undefined
    );
    const decided = await service.saveAppConfigurationPage(
      connection,
      {
        leadId: '1',
        saves: [
          { ...leadSave, reviewedRevision: reviewed[0], choices: { onboarding: 'studio' } },
          { ...introSave, reviewedRevision: reviewed[1], choices: { introSlides: 'mainserver' } },
        ],
      },
      access
    );
    expect(statuses(decided)).toEqual([
      ['1', 'saved'],
      ['2', 'saved'],
    ]);
    expect(writes()).toEqual(['1']);
  });

  it('names only a refusal that saving again cannot resolve, not the conflicts before it', async () => {
    const { service, writes, store } = mainserver([lead, intro]);
    const saves = [saveOf(lead, { onboarding: { set: true } }), saveOf(intro, introChange)];
    const current = store.get('1');
    if (current)
      Object.assign(current, { content: JSON.stringify({ settings: {} }), revision: 'g2' });
    const slidesNow = store.get('2');
    if (slidesNow) Object.assign(slidesNow, { content: '{ not json', revision: 'i2' });
    const result = await service.saveAppConfigurationPage(connection, { leadId: '1', saves }, access);
    expect(statuses(result)).toEqual([
      ['1', 'unprocessed'],
      ['2', 'unsupported'],
    ]);
    expect(writes()).toEqual([]);
  });

  it('ends the sequence at a failed write and keeps the confirmed one', async () => {
    const { service, writes } = mainserver([lead, intro], { failWrite: '1' });
    const result = await service.saveAppConfigurationPage(
      connection,
      {
        leadId: '1',
        saves: [saveOf(lead, { onboarding: { set: true } }), saveOf(intro, introChange)],
      },
      access
    );
    expect(statuses(result)).toEqual([
      ['1', 'unconfirmed'],
      ['2', 'unprocessed'],
    ]);
    expect(writes()).toEqual(['1']);
  });

  it('refuses a follow document of another variant than the server picks', async () => {
    const versionedLead: Stored = { ...lead, id: '3', version: '5.0.0' };
    const olderIntro: Stored = { ...intro, id: '4', version: '4.1.0' };
    const { service, writes } = mainserver([lead, versionedLead, intro, olderIntro]);
    const result = await service.saveAppConfigurationPage(
      connection,
      { leadId: '3', saves: [saveOf(olderIntro, introChange)] },
      access
    );
    expect(result.documents).toEqual([
      { id: '4', result: { status: 'rejected', reason: 'documentRangeMismatch' } },
    ]);
    expect(writes()).toEqual([]);
  });

  it('edits a single unversioned follow document only from the newest lead variant', async () => {
    const newest: Stored = { ...lead, id: '3', version: '5.0.0' };
    const records = [lead, newest, intro];
    const fromNewest = await mainserver(records).service.saveAppConfigurationPage(
      connection,
      { leadId: '3', saves: [saveOf(intro, introChange)] },
      access
    );
    expect(statuses(fromNewest)).toEqual([['2', 'saved']]);
    const fromOlder = await mainserver(records).service.saveAppConfigurationPage(
      connection,
      { leadId: '1', saves: [saveOf(intro, introChange)] },
      access
    );
    expect(fromOlder.documents[0]?.result).toEqual({
      status: 'rejected',
      reason: 'documentRangeMismatch',
    });
  });

  it('refuses two saves of one document type and a lead id of another file', async () => {
    const { service } = mainserver([lead, intro]);
    const twice = await service.saveAppConfigurationPage(
      connection,
      {
        leadId: '1',
        saves: [
          saveOf(lead, { onboarding: { set: true } }),
          saveOf(lead, { onboarding: { set: true } }),
        ],
      },
      access
    );
    expect(twice.documents.map(({ result }) => result)).toEqual([
      { status: 'unprocessed' },
      { status: 'rejected', reason: 'foreignDocument' },
    ]);
    const foreignLead = await service.saveAppConfigurationPage(
      connection,
      { leadId: '2', saves: [saveOf(intro, introChange)] },
      access
    );
    expect(foreignLead.documents[0]?.result).toEqual({
      status: 'rejected',
      reason: 'foreignDocument',
    });
  });

  it('answers invalid changes of any document without a write', async () => {
    const { service, writes } = mainserver([lead, intro]);
    const result = await service.saveAppConfigurationPage(
      connection,
      {
        leadId: '1',
        saves: [
          saveOf(lead, { onboarding: { set: true } }),
          saveOf(intro, {
            introSlides: { set: [{ origin: 0, title: 'A', text: 'B', image: 'http://x' }] },
          }),
        ],
      },
      access
    );
    expect(statuses(result)).toEqual([
      ['1', 'unprocessed'],
      ['2', 'invalid'],
    ]);
    expect(writes()).toEqual([]);
  });

  it('refuses the privacy action in an intro variant that ends before app 4.1.0 (decision 9)', async () => {
    const lead4: Stored = { ...lead, id: '3', version: '4.0.0' };
    const lead5: Stored = { ...lead, id: '5', version: '4.1.0' };
    const intro4: Stored = { ...intro, id: '4', version: '4.0.0' };
    const intro5: Stored = { ...intro, id: '6', version: '4.1.0' };
    const { service, writes } = mainserver([lead4, lead5, intro4, intro5]);
    const privacy = {
      introSlides: {
        set: [{ origin: 0, title: 'A', text: 'B', image: 'https://x.de/a.png', onLeaveSlide: 'termsAndConditions' }],
      },
    };
    const result = await service.saveAppConfigurationPage(
      connection,
      { leadId: '3', saves: [saveOf(intro4, privacy as never)] },
      access
    );
    expect(result.documents[0]?.result).toEqual({ status: 'rejected', reason: 'belowMinAppVersion' });
    expect(writes()).toEqual([]);
  });

  it('refuses a follower-only save when the lead document is not readable (review #2181)', async () => {
    const { service, writes } = mainserver([lead, intro]);
    const result = await service.saveAppConfigurationPage(
      connection,
      { leadId: '1', saves: [saveOf(intro, introChange)] },
      { allFiles: false, documents: ['appIntroSlides'] }
    );
    expect(result.documents[0]?.result).toEqual({ status: 'rejected', reason: 'foreignDocument' });
    expect(writes()).toEqual([]);
  });
});
