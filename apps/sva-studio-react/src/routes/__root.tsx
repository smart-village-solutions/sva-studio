/**
 * Root-Route-Konfiguration der Anwendung inklusive Dokument-Shell.
 */
import { TanStackDevtools } from '@tanstack/react-devtools';
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  useMatches,
  useRouterState,
} from '@tanstack/react-router';
import { resolveActiveRouteDocumentation } from '@sva/routing/documentation';
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
import { createServerOnlyFn } from '@tanstack/react-start';
import React from 'react';

import AppShell from '../components/AppShell';
import ErrorFallback from '../components/ErrorFallback';
import NotFound from '../components/NotFound';
import { resolveBreadcrumbItems } from '../lib/breadcrumbs';
import {
  PLUGIN_ROUTE_SCOPE_META_NAME,
  readDocumentPluginRouteScope,
  type PluginRouteScope,
} from '../lib/plugin-route-scope';
import type { StudioReleaseNotes } from '../lib/studio-release-notes.shared';
import type { DocumentNavigation } from '../components/sidebar-access';
import { createThemeBootstrapScript } from '../lib/theme';
import {
  FALLOW_BROWSER_BEACON_META_NAME,
  isStudioUiPatternsEnabled,
  normalizeStudioParentDomain,
  readDocumentFallowBrowserBeaconKey,
  readDocumentStudioParentDomain,
  readDocumentStudioUiPatternsEnabled,
  STUDIO_PARENT_DOMAIN_META_NAME,
  STUDIO_UI_PATTERNS_META_NAME,
} from '../lib/studio-runtime-config';
import { AuthProvider } from '../providers/auth-provider';
import { EffectiveAccessProvider } from '../providers/effective-access-provider';
import { OrganizationContextProvider } from '../hooks/use-organization-context';
import { LocaleProvider } from '../providers/locale-provider';
import { StudioBrandingProvider, useStudioBranding } from '../providers/studio-branding-provider';
import { ThemeProvider } from '../providers/theme-provider';
import { t } from '../i18n';

import {
  readDocumentStudioBranding,
  resolveStudioBranding,
  STUDIO_BRANDING_PROFILES,
  STUDIO_BRANDING_META_NAME,
  type StudioBranding,
} from '../lib/studio-branding';

import appCssHref from '../styles.css?url';
import { AppModulesArea } from './app-configuration/-app-modules-area';

const tanstackDevtoolsEnabled =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_TANSTACK_DEVTOOLS === 'true';
const themeBootstrapScript = createThemeBootstrapScript();

export const ensureRootSdkInitialized = createServerOnlyFn(async () => {
  const { ensureSdkInitialized } = await import('../lib/init-sdk.server');
  await ensureSdkInitialized();
});

export const resolveRootPluginRouteScope = createServerOnlyFn(async () => {
  const [{ getRequest }, { resolveServerPluginRouteScope }] = await Promise.all([
    import('@tanstack/react-start/server'),
    import('../lib/plugin-route-scope.server'),
  ]);
  return resolveServerPluginRouteScope(getRequest());
});

export const resolveServerStudioBranding = createServerOnlyFn(() =>
  resolveStudioBranding(process.env.SVA_STUDIO_BRANDING)
);

export const resolveServerStudioParentDomain = createServerOnlyFn(() =>
  normalizeStudioParentDomain(process.env.SVA_PARENT_DOMAIN)
);

export const resolveServerStudioUiPatterns = createServerOnlyFn(() =>
  isStudioUiPatternsEnabled(process.env.SVA_DEPLOYMENT_ENVIRONMENT, import.meta.env.DEV)
);

export const resolveServerFallowBrowserBeaconKey = createServerOnlyFn(() => {
  const key = process.env.FALLOW_BROWSER_INGEST_KEY;
  return process.env.SVA_DEPLOYMENT_ENVIRONMENT === 'staging' &&
    key?.startsWith('fallow_pub_k1_')
    ? key
    : '';
});

export const loadDocumentSession = createServerOnlyFn(async () => {
  const { getRequest, setResponseHeader } = await import('@tanstack/react-start/server');
  const request = getRequest();
  // The SSR navigation can depend on the session. Do not reuse the document for another user.
  setResponseHeader('Cache-Control', 'private, no-store');
  if (!request.headers.has('cookie')) return {};
  const { loadDocumentNavigation } = await import('../lib/document-navigation.server');
  const session = await loadDocumentNavigation(request);
  if (!session.initiallyAuthenticated || new URL(request.url).pathname.replace(/\/$/, '') !== '/changelog') {
    return session;
  }
  const { loadStudioReleaseNotes } = await import('../lib/studio-release-notes.server');
  const releases = await loadStudioReleaseNotes().catch(() => undefined);
  return releases ? { ...session, changelogReleases: releases } : session;
});

/** Initialisiert SDK und öffentliche Laufzeitkonfiguration für die Root-Route. */
export const loadRootData = async () => {
  if (import.meta.env.SSR) {
    await ensureRootSdkInitialized();
    const [pluginRouteScope, session] = await Promise.all([
      resolveRootPluginRouteScope(),
      loadDocumentSession(),
    ]);
    return {
      ...session,
      pluginRouteScope,
      studioBranding: resolveServerStudioBranding(),
      studioParentDomain: resolveServerStudioParentDomain(),
      fallowBrowserBeaconKey: resolveServerFallowBrowserBeaconKey(),
      ...(resolveServerStudioUiPatterns() ? { studioUiPatternsEnabled: true } : {}),
    };
  }
  return {
    pluginRouteScope: readDocumentPluginRouteScope() ?? 'platform',
    studioBranding: readDocumentStudioBranding(),
    studioParentDomain: readDocumentStudioParentDomain(),
    fallowBrowserBeaconKey: readDocumentFallowBrowserBeaconKey(),
    ...(readDocumentStudioUiPatternsEnabled() ? { studioUiPatternsEnabled: true } : {}),
  };
};

export type RootLoaderData = {
  readonly initiallyAuthenticated?: boolean;
  readonly navigation?: DocumentNavigation;
  readonly changelogReleases?: StudioReleaseNotes;
  readonly pluginRouteScope: PluginRouteScope;
  readonly studioBranding: StudioBranding;
  readonly studioParentDomain: string;
  readonly fallowBrowserBeaconKey?: string;
  readonly studioUiPatternsEnabled?: boolean;
};

/**
 * Definiert Meta- und Link-Tags für das Root-Dokument.
 */
export const getRootHead = ({ loaderData }: { loaderData?: RootLoaderData } = {}) => ({
  meta: [
    {
      charSet: 'utf-8',
    },
    {
      name: 'viewport',
      content: 'width=device-width, initial-scale=1',
    },
    {
      title: t(
        STUDIO_BRANDING_PROFILES[resolveStudioBranding(loaderData?.studioBranding)].appNameKey
      ),
    },
    ...(loaderData
      ? [
          {
            name: STUDIO_BRANDING_META_NAME,
            content: loaderData.studioBranding,
          },
          {
            name: PLUGIN_ROUTE_SCOPE_META_NAME,
            content: loaderData.pluginRouteScope,
          },
          {
            name: STUDIO_PARENT_DOMAIN_META_NAME,
            content: loaderData.studioParentDomain,
          },
          ...(loaderData.fallowBrowserBeaconKey
            ? [{ name: FALLOW_BROWSER_BEACON_META_NAME, content: loaderData.fallowBrowserBeaconKey }]
            : []),
          ...(loaderData.studioUiPatternsEnabled
            ? [{ name: STUDIO_UI_PATTERNS_META_NAME, content: 'enabled' }]
            : []),
        ]
      : []),
  ],
  links: [
    {
      rel: 'stylesheet',
      href: appCssHref,
    },
  ],
});

export const createAppRootRoute = () => createRootRoute({
  errorComponent: ErrorFallback,
  notFoundComponent: NotFound,
  loader: loadRootData,
  head: getRootHead,
  component: RootComponent,
});

export const Route = createAppRootRoute();

export const rootRoute = Route;

/**
 * Rendert das HTML-Grundgerüst mit Header, Shell-Layout und Devtools.
 *
 * Die Shell bleibt bei normaler Route-Navigation stabil gemountet; Loading bleibt lokal im Routeninhalt.
 */
function RootComponent() {
  return (
    <RootDocument>
      <AppModulesArea>
        <Outlet />
      </AppModulesArea>
    </RootDocument>
  );
}

export function RootDocument({ children }: Readonly<{ children: React.ReactNode }>) {
  const matches = useMatches();
  const rootLoaderData: unknown = matches.find((match) => match.routeId === '__root__')?.loaderData;
  const studioBranding = resolveStudioBranding(
    rootLoaderData && typeof rootLoaderData === 'object' && 'studioBranding' in rootLoaderData
      ? rootLoaderData.studioBranding
      : undefined
  );
  const routeDocumentation = resolveActiveRouteDocumentation(matches);
  const isNavigating = useRouterState({
    select: (state) =>
      Boolean(state.resolvedLocation) &&
      (state.status === 'pending' || state.isLoading) &&
      state.location.href !== state.resolvedLocation?.href,
  });
  const currentPathname = useRouterState({
    select: (state) => state.resolvedLocation?.pathname ?? state.location.pathname,
  });
  const [isHydrated, setIsHydrated] = React.useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);

  React.useEffect(() => {
    setIsHydrated(true);
  }, []);

  React.useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [currentPathname]);

  React.useEffect(() => {
    const mainElement = globalThis.document.getElementById('main-content');
    mainElement?.focus({ preventScroll: true });
  }, [currentPathname]);

  return (
    <html lang="de" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          // fallow-ignore-next-line security-sink -- Das Theme-Skript besteht aus festen Anwendungsliteralen ohne eingebettete Nutzereingaben.
          dangerouslySetInnerHTML={{ __html: themeBootstrapScript }}
          data-theme-bootstrap="true"
        />
      </head>
      <body
        className="flex min-h-screen flex-col bg-background text-foreground antialiased"
        suppressHydrationWarning
      >
        <AuthProvider>
          <OrganizationContextProvider>
            <EffectiveAccessProvider>
              <LocaleProvider>
                <StudioBrandingProvider branding={studioBranding}>
                  <RootDocumentEffects currentPathname={currentPathname} />
                  <a
                    href="#main-content"
                    onClick={() => {
                      const mainElement = globalThis.document.getElementById('main-content');
                      if (mainElement) {
                        mainElement.focus();
                      }
                    }}
                    className="sr-only left-3 top-3 z-50 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-shell focus:not-sr-only focus:absolute"
                  >
                    {t('shell.skipToContent')}
                  </a>
                  <ThemeProvider>
                    <AppShell
                      currentPathname={currentPathname}
                      initiallyAuthenticated={
                        (rootLoaderData as RootLoaderData | undefined)?.initiallyAuthenticated
                      }
                      initialNavigation={(rootLoaderData as RootLoaderData | undefined)?.navigation}
                      showUiPatterns={
                        (rootLoaderData as RootLoaderData | undefined)?.studioUiPatternsEnabled
                      }
                      isNavigating={isHydrated && isNavigating}
                      isMobileSidebarOpen={isMobileSidebarOpen}
                      onMobileSidebarOpenChange={setIsMobileSidebarOpen}
                      documentationPageId={
                        routeDocumentation?.kind === 'page' ? routeDocumentation.id : undefined
                      }
                    >
                      {children}
                    </AppShell>
                  </ThemeProvider>
                </StudioBrandingProvider>
              </LocaleProvider>
            </EffectiveAccessProvider>
          </OrganizationContextProvider>
        </AuthProvider>
        {tanstackDevtoolsEnabled ? (
          <TanStackDevtools
            config={{
              position: 'bottom-right',
            }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        ) : null}
        <Scripts />
      </body>
    </html>
  );
}

function RootDocumentEffects({ currentPathname }: Readonly<{ currentPathname: string }>) {
  const { appName } = useStudioBranding();

  React.useEffect(() => {
    const breadcrumbItems = resolveBreadcrumbItems(currentPathname);
    const currentLabel = breadcrumbItems[breadcrumbItems.length - 1]?.label;
    if (currentLabel) {
      globalThis.document.title = `${currentLabel} | ${appName}`;
    }
  }, [appName, currentPathname]);

  return null;
}
