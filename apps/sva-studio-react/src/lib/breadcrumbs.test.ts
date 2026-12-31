import { describe, expect, it, vi } from 'vitest';

import './plugins';
import { resolveBreadcrumbItems } from './breadcrumbs';

vi.mock('./plugins', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./plugins')>();
  return {
    ...actual,
    studioPlugins: [
      ...actual.studioPlugins,
      {
        id: 'application-workspace',
        displayName: 'Workspace fixture',
        routes: [
          { id: 'overview', path: '/plugins/application-workspace', component: () => null },
          {
            id: 'settings',
            path: '/plugins/application-workspace/settings',
            component: () => null,
          },
        ],
        settings: { routeId: 'settings' },
        navigation: [
          {
            id: 'workspace',
            to: '/plugins/application-workspace',
            section: 'header',
            titleKey: 'shell.header.applications',
          },
        ],
      },
    ],
  };
});

describe('resolveBreadcrumbItems', () => {
  it.each([
    ['/admin/jobs/42', 'jobs.job', 'Stellenanzeigen', 'Stellenanzeige bearbeiten'],
    [
      '/admin/construction-sites/42',
      'construction-sites.construction-site',
      'Baustellen',
      'Baustelle bearbeiten',
    ],
  ] as const)('links %s back to its filtered list', (path, type, listLabel, detailLabel) => {
    expect(resolveBreadcrumbItems(path).slice(1)).toEqual([
      { href: '/admin/content', label: listLabel, search: { type, page: 1 } },
      { href: undefined, label: detailLabel },
    ]);
  });

  it.each(['organizations', 'groups', 'legal-texts'] as const)(
    'links the %s detail breadcrumb to its resource list',
    (resource) => {
      expect(resolveBreadcrumbItems(`/admin/${resource}/42`).at(-2)?.href).toBe(
        `/admin/${resource}`
      );
    }
  );

  it('uses the authentication policy label on its breadcrumb', () => {
    expect(resolveBreadcrumbItems('/admin/users/authentication-policy').at(-1)?.label).toBe(
      'Anmelderichtlinie'
    );
  });

  it('shows the app hierarchy without a link to a nonexistent group page', () => {
    expect(resolveBreadcrumbItems('/admin/app-translations')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { label: 'Gemeinsame App-Texte' },
    ]);
    expect(resolveBreadcrumbItems('/app-texts')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { label: 'App-Texte' },
    ]);
    expect(resolveBreadcrumbItems('/app-configuration')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { label: 'App-Konfiguration' },
    ]);
    expect(resolveBreadcrumbItems('/app-configuration/modules')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { label: 'Module' },
    ]);
    expect(resolveBreadcrumbItems('/app-configuration/modules/weather')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { href: '/app-configuration/modules', label: 'Module' },
      { label: 'Wetter' },
    ]);
    expect(resolveBreadcrumbItems('/app-configuration/modules/places')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { href: '/app-configuration/modules', label: 'Module' },
      { label: 'Orte' },
    ]);
    expect(resolveBreadcrumbItems('/app-configuration/general')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { label: 'Allgemein' },
    ]);
    expect(resolveBreadcrumbItems('/app-configuration/modules/news')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { href: '/app-configuration/modules', label: 'Module' },
      { label: 'Nachrichten' },
    ]);
    expect(resolveBreadcrumbItems('/app-configuration/modules/events')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { href: '/app-configuration/modules', label: 'Module' },
      { label: 'Events' },
    ]);
    expect(resolveBreadcrumbItems('/plugins/app-translations')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'App' },
      { label: 'Mehrsprachigkeit' },
    ]);
  });
  it('uses the Waste page title for the Waste breadcrumb', () => {
    expect(resolveBreadcrumbItems('/plugins/waste-management')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'Abfallkalender' },
    ]);
  });

  it('returns content breadcrumbs for canonical admin content paths', () => {
    expect(resolveBreadcrumbItems('/admin/content/content-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/content', label: 'Inhalte' },
      { label: 'Inhalt bearbeiten' },
    ]);
  });

  it('returns edit breadcrumbs for dynamic user detail pages', () => {
    expect(resolveBreadcrumbItems('/admin/users/123')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/users', label: 'Benutzerverwaltung' },
      { label: 'Nutzer bearbeiten' },
    ]);
  });

  it('labels the tenant email templates page before matching a dynamic user', () => {
    expect(resolveBreadcrumbItems('/admin/users/invitation-template')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/users', label: 'Benutzerverwaltung' },
      { label: 'E-Mail-Vorlagen' },
    ]);
  });

  it('returns role detail breadcrumbs for dynamic role pages', () => {
    expect(resolveBreadcrumbItems('/admin/roles/role-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/roles', label: 'Rollenverwaltung' },
      { label: 'Rolle bearbeiten' },
    ]);
  });

  it('links static-page detail and creation routes to the dedicated overview', () => {
    const overview = { href: '/admin/static-pages', label: 'Statische Seiten' };
    expect(resolveBreadcrumbItems('/admin/static-pages')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'Statische Seiten' },
    ]);
    expect(resolveBreadcrumbItems('/admin/static-pages/12')).toEqual([
      { href: '/', label: 'Übersicht' },
      overview,
      { label: 'Statische Seite öffnen' },
    ]);
    expect(resolveBreadcrumbItems('/admin/static-pages/new')).toEqual([
      { href: '/', label: 'Übersicht' },
      overview,
      { label: 'Statische Seite erstellen' },
    ]);
  });

  it('returns create breadcrumbs for the news plugin', () => {
    expect(resolveBreadcrumbItems('/admin/news/new')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/content', label: 'Inhalte' },
      { label: 'Nachricht anlegen' },
    ]);
  });

  it('returns edit breadcrumbs for dynamic news pages', () => {
    expect(resolveBreadcrumbItems('/admin/news/content-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/content', label: 'Inhalte' },
      { label: 'Nachricht bearbeiten' },
    ]);
  });

  it('returns content breadcrumbs for event create and edit pages', () => {
    expect(resolveBreadcrumbItems('/admin/events/new')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/content', label: 'Inhalte' },
      { label: 'Veranstaltung anlegen' },
    ]);

    expect(resolveBreadcrumbItems('/admin/events/event-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/content', label: 'Inhalte' },
      { label: 'Veranstaltung bearbeiten' },
    ]);
  });

  it('returns content breadcrumbs for poi create and edit pages', () => {
    expect(resolveBreadcrumbItems('/admin/poi/new')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/content', label: 'Inhalte' },
      { label: 'Ort anlegen' },
    ]);

    expect(resolveBreadcrumbItems('/admin/poi/poi-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/content', label: 'Inhalte' },
      { label: 'Ort bearbeiten' },
    ]);
  });

  it.each([
    ['tours', 'Tour anlegen', 'Tour bearbeiten'],
    ['generic-items', 'Generischen Inhalt anlegen', 'Generischen Inhalt bearbeiten'],
    ['vouchers', 'Gutschein erstellen', 'Gutschein bearbeiten'],
    ['faq', 'FAQ anlegen', 'FAQ bearbeiten'],
    ['cockpit-cards', 'Kachel anlegen', 'Kachel bearbeiten'],
    ['surveys', 'Umfrage anlegen', 'Umfrage bearbeiten'],
  ])(
    'returns content breadcrumbs for %s create and edit pages',
    (basePath, createTitle, editTitle) => {
      expect(resolveBreadcrumbItems(`/admin/${basePath}/new`)).toEqual([
        { href: '/', label: 'Übersicht' },
        { href: '/admin/content', label: 'Inhalte' },
        { label: createTitle },
      ]);

      expect(resolveBreadcrumbItems(`/admin/${basePath}/content-1`)).toEqual([
        { href: '/', label: 'Übersicht' },
        { href: '/admin/content', label: 'Inhalte' },
        { label: editTitle },
      ]);
    }
  );

  it('falls back to overview for unknown paths', () => {
    expect(resolveBreadcrumbItems('/unbekannt')).toEqual([{ label: 'Übersicht' }]);
  });

  it('returns monitoring job breadcrumbs for list and detail pages', () => {
    expect(resolveBreadcrumbItems('/monitoring/jobs')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'Monitoring Jobs' },
    ]);

    expect(resolveBreadcrumbItems('/monitoring/jobs/job-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/monitoring/jobs', label: 'Monitoring Jobs' },
      { label: 'Job-Details' },
    ]);
  });

  it('returns IAM governance and DSR detail breadcrumbs', () => {
    expect(resolveBreadcrumbItems('/admin/iam/governance/case-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/iam', label: 'Rechte und Vorgänge prüfen' },
      { label: 'Governance-Detail' },
    ]);

    expect(resolveBreadcrumbItems('/admin/iam/dsr/case-2')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/admin/iam', label: 'Rechte und Vorgänge prüfen' },
      { label: 'Datenschutzfall-Detail' },
    ]);
  });

  it('returns account rules breadcrumbs', () => {
    expect(resolveBreadcrumbItems('/account/rules')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/account', label: 'Mein Konto' },
      { label: 'Kontoregeln' },
    ]);
  });

  it('returns account privacy detail breadcrumbs', () => {
    expect(resolveBreadcrumbItems('/account/privacy/case-1')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/account', label: 'Mein Konto' },
      { href: '/account/privacy', label: 'Datenschutz & Transparenz' },
      { label: 'Datenschutzfall-Detail' },
    ]);
  });
  it('uses injected plugin header and settings contributions without requiring a package', () => {
    expect(resolveBreadcrumbItems('/plugins/application-workspace')).toEqual([
      { href: '/', label: 'Übersicht' },
      { label: 'Anwendungen' },
    ]);
    expect(resolveBreadcrumbItems('/plugins/application-workspace/settings')).toEqual([
      { href: '/', label: 'Übersicht' },
      { href: '/plugins/application-workspace', label: 'Anwendungen' },
      { label: 'Plugin-Einstellungen' },
    ]);
  });
});
