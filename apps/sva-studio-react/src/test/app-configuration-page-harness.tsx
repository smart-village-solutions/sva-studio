import type React from 'react';
import { vi } from 'vitest';

/**
 * Shared test harness of the App › Module pages. Each test file keeps its `vi.mock` lines (they
 * are hoisted per file) and takes the module bodies from here:
 *
 * vi.mock('@tanstack/react-start', async () =>
 *   (await import('../../test/app-configuration-page-harness')).pageMocks.reactStart);
 */

type VersionRecord = { id: string; name: string; version: string | null; updatedAt: string };
type User = { id: string; instanceId: string } | null;
type Organization = { activeOrganizationId: string } | undefined;

export const pageState = {
  read: vi.fn(),
  save: vi.fn(),
  savePage: vi.fn(),
  htmlPages: vi.fn(),
  canWrite: true,
  snapshot: 'ready',
  pathname: '/app-configuration/modules',
  user: { id: 'user', instanceId: 'sandbox' } as User,
  organization: { activeOrganizationId: 'org' } as Organization,
  records: [] as VersionRecord[],
  documents: {} as Record<string, unknown>,
};

export const pageMocks = {
  reactStart: { useServerFn: (fn: unknown) => fn },
  reactRouter: {
    useRouterState: ({ select }: { select: (s: unknown) => string }) =>
      select({ location: { pathname: pageState.pathname } }),
    Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
  },
  syncApi: {
    readAppConfiguration: (...args: unknown[]) => pageState.read(...args),
    saveAppConfiguration: (...args: unknown[]) => pageState.save(...args),
    saveAppConfigurationPage: (...args: unknown[]) => pageState.savePage(...args),
    readAppConfigurationHtmlPages: (...args: unknown[]) => pageState.htmlPages(...args),
  },
  auth: { useAuth: () => ({ user: pageState.user }) },
  organization: {
    useOrganizationContext: () => ({ context: pageState.organization }),
  },
  access: {
    useEffectiveAccess: () => ({
      snapshot: { status: pageState.snapshot },
      decide: (requirement: { actions: { values: string[] } }) => ({
        status:
          pageState.canWrite ||
          !requirement.actions.values.some((action) => action.endsWith('.update'))
            ? 'allowed'
            : 'denied',
      }),
    }),
  },
  leaveBoundary: {
    ContentEditorLeaveBoundary: ({ children }: { children: React.ReactNode }) => children,
  },
};

/** A variant of the version list, of `globalSettings` unless named. */
export const versionRecord = (
  id: string,
  version: string | null,
  name = 'globalSettings'
): VersionRecord => ({
  id,
  name,
  version,
  updatedAt: '2026-12-01T00:00:00Z',
});

/**
 * Resets the page state: the given variants, rights and documents built by `documentFor`, unless a
 * test puts its own into `pageState.documents`.
 */
export const resetPageState = ({
  pathname,
  records,
  documentFor,
}: {
  pathname: string;
  records: VersionRecord[];
  documentFor: (id: string) => unknown;
}) => {
  pageState.canWrite = true;
  pageState.snapshot = 'ready';
  pageState.pathname = pathname;
  pageState.user = { id: 'user', instanceId: 'sandbox' };
  pageState.organization = { activeOrganizationId: 'org' };
  pageState.records = records;
  pageState.documents = {};
  pageState.htmlPages.mockResolvedValue({ ok: true, data: [] });
  pageState.read.mockImplementation(async ({ data }: { data: { id?: string } }) =>
    data.id === undefined
      ? { ok: true, data: pageState.records }
      : { ok: true, data: pageState.documents[data.id] ?? documentFor(data.id) }
  );
};
