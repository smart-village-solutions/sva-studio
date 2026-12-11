import React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { IconHeart as Heart } from '@tabler/icons-react';

import { t } from '../i18n';
import { readLatestAuthDiagnosticSnapshot } from '../lib/auth-diagnostics';
import { createLoginHref, sanitizeReturnTo } from '../lib/auth-navigation';
import {
  formatPermissionDenialMessage,
  readPermissionDenialFromSearch,
} from '../lib/permission-denial-presentation';
import { resolvePermissionTitle } from '../lib/permission-labels';
import { useAuth } from '../providers/auth-provider';
import { useStudioBranding } from '../providers/studio-branding-provider';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Button, StudioLoadingState, StudioPageTitle } from '@sva/studio-ui-react';
import { HomeActionCards } from './-home-action-cards';

type HomeRouteState = {
  readonly authStateError: string | null;
  readonly routeError: string | null;
  readonly authReturnTo: string | null;
  readonly shouldStartLoginRedirect: boolean;
  readonly showDevLoginPrompt: boolean;
  readonly consumedAuthSearch: boolean;
};

const AUTH_STATE_ERROR_KEYS = {
  error: 'home.authError.loginFailed',
  'state-expired': 'home.authError.stateExpired',
  'session-expired': 'home.authError.sessionExpired',
} as const;

const hasOwn = <T extends object>(value: T, key: PropertyKey): key is keyof T =>
  Object.prototype.hasOwnProperty.call(value, key);

const resolveHomeAuthStateError = (authState: string | null): string | null => {
  if (!authState || !hasOwn(AUTH_STATE_ERROR_KEYS, authState)) {
    return null;
  }

  const translationKey = AUTH_STATE_ERROR_KEYS[authState];
  return typeof translationKey === 'string' ? t(translationKey) : null;
};

const resolveHomeRouteState = (): HomeRouteState => {
  const search = new URLSearchParams(window.location.search);
  const authState = search.get('auth');
  const routeErrorCode = search.get('error');
  const permissionDenial = readPermissionDenialFromSearch(search);
  const consumedAuthSearch =
    search.has('auth') ||
    search.has('error') ||
    search.has('returnTo') ||
    search.has('requiredPermission') ||
    search.has('permissionMode') ||
    search.has('permissionReason');

  return {
    authReturnTo: sanitizeReturnTo(search.get('returnTo')),
    shouldStartLoginRedirect: authState === 'login',
    showDevLoginPrompt: authState === 'dev-login',
    authStateError: resolveHomeAuthStateError(authState),
    routeError:
      routeErrorCode === 'auth.insufficientRole' && permissionDenial
        ? formatPermissionDenialMessage(permissionDenial, {
            resolveTitle: resolvePermissionTitle,
            translate: t,
          })
        : routeErrorCode === 'auth.insufficientRole'
          ? t('home.authError.insufficientRole')
          : null,
    consumedAuthSearch,
  };
};

const clearConsumedHomeAuthSearch = (): void => {
  const url = new URL(window.location.href);
  url.searchParams.delete('auth');
  url.searchParams.delete('error');
  url.searchParams.delete('returnTo');
  url.searchParams.delete('requiredPermission');
  url.searchParams.delete('permissionMode');
  url.searchParams.delete('permissionReason');
  const nextSearch = url.searchParams.toString();
  const nextHref = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
  window.history.replaceState(window.history.state, '', nextHref);
};

const AnonymousHeroActions = ({
  loginHref,
  loginWithDevAuth,
}: {
  readonly loginHref: string;
  readonly loginWithDevAuth?: () => Promise<void> | void;
}) => (
  <div className="flex w-full max-w-xl flex-col items-center gap-3 sm:flex-row sm:justify-center">
    <Button
      asChild={!loginWithDevAuth}
      type={loginWithDevAuth ? 'button' : undefined}
      onClick={loginWithDevAuth ? () => void loginWithDevAuth() : undefined}
      className="h-12 min-w-48 rounded-full px-8 text-base"
    >
      {loginWithDevAuth ? (
        t('shell.header.login')
      ) : (
        <a href={loginHref}>{t('shell.header.login')}</a>
      )}
    </Button>
  </div>
);

const HomeOpenSourceClaim = () => (
  <p className="text-sm font-medium text-muted-foreground">
    <a
      href="https://github.com/smart-village-solutions/sva-studio"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 underline-offset-4 transition-colors hover:text-foreground hover:underline"
    >
      <span>{`${t('home.hero.openSourcePrefix')} `}</span>
      <span
        aria-label={t('home.hero.openSourceLoveLabel')}
        className="inline-flex items-center text-rose-500"
      >
        <Heart aria-hidden="true" className="h-4 w-4 fill-current" />
        <span className="sr-only">{t('home.hero.openSourceLoveLabel')}</span>
      </span>
      <span>{` ${t('home.hero.openSourceSuffix')}`}</span>
    </a>
  </p>
);

const DevAuthPrompt = ({
  showDevLoginPrompt,
  loginWithDevAuth,
}: {
  readonly showDevLoginPrompt: boolean;
  readonly loginWithDevAuth: () => Promise<void> | void;
}) => (
  <div className="flex flex-wrap items-center justify-center gap-3">
    <span className="rounded-full border border-amber-300/70 bg-amber-100 px-3 py-1 text-xs font-medium uppercase tracking-[0.2em] text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-200">
      {t('shell.header.devAuthBadge')}
    </span>
    <Button type="button" onClick={() => void loginWithDevAuth()}>
      {t('shell.header.devLogin')}
    </Button>
    {showDevLoginPrompt ? (
      <span className="text-sm text-muted-foreground">{t('home.devAuth.prompt')}</span>
    ) : null}
  </div>
);

const HomeAuthErrorBanner = ({
  authError,
  authDiagnosticSnapshot,
  authErrorLoginHref,
}: {
  readonly authError: string;
  readonly authDiagnosticSnapshot: ReturnType<typeof readLatestAuthDiagnosticSnapshot>;
  readonly authErrorLoginHref: string | null;
}) => (
  <Alert className="flex max-w-2xl flex-col gap-3 border-secondary/40 bg-secondary/10 text-sm text-secondary sm:flex-row sm:items-center sm:justify-between">
    <AlertDescription>{authError}</AlertDescription>
    <div className="flex flex-col items-start gap-2 sm:items-end">
      {authDiagnosticSnapshot.requestId ? (
        <span>
          {t('home.authError.requestId', { requestId: authDiagnosticSnapshot.requestId })}
        </span>
      ) : null}
      {authDiagnosticSnapshot.authFlowId ? (
        <span>
          {t('home.authError.authFlowId', { authFlowId: authDiagnosticSnapshot.authFlowId })}
        </span>
      ) : null}
      {authErrorLoginHref ? (
        <Button asChild size="sm" variant="secondary">
          <a href={authErrorLoginHref}>{t('home.authError.loginAction')}</a>
        </Button>
      ) : null}
    </div>
  </Alert>
);

export const HomePage = ({
  initiallyAuthenticated = false,
}: Readonly<{ initiallyAuthenticated?: boolean }>) => {
  const navigate = useNavigate();
  const { appName, branding, profile: brandingProfile } = useStudioBranding();
  const {
    user,
    isAuthenticated,
    isLoading,
    error,
    sessionRecoveryFailed,
    isDevAuthAvailable,
    loginWithDevAuth,
  } = useAuth();
  const initialRouteState = React.useMemo(
    () => (typeof window === 'undefined' ? null : resolveHomeRouteState()),
    []
  );
  const authStateError = initialRouteState?.authStateError ?? null;
  const showDevLoginPrompt = initialRouteState?.showDevLoginPrompt ?? false;
  const routeError = initialRouteState?.routeError ?? null;
  const authReturnTo = initialRouteState?.authReturnTo ?? null;
  const shouldStartLoginRedirect = initialRouteState?.shouldStartLoginRedirect ?? false;
  const [authDiagnosticSnapshot, setAuthDiagnosticSnapshot] = React.useState(
    readLatestAuthDiagnosticSnapshot()
  );

  React.useEffect(() => {
    if (initialRouteState?.consumedAuthSearch && !initialRouteState.shouldStartLoginRedirect) {
      clearConsumedHomeAuthSearch();
    }
  }, [initialRouteState]);

  React.useEffect(() => {
    setAuthDiagnosticSnapshot(readLatestAuthDiagnosticSnapshot());
  }, [error, sessionRecoveryFailed]);

  React.useEffect(() => {
    if (!shouldStartLoginRedirect || isLoading) {
      return;
    }

    if (isAuthenticated) {
      if (
        authReturnTo &&
        authReturnTo !== '/' &&
        new URL(authReturnTo, window.location.origin).origin === window.location.origin
      ) {
        void navigate({ href: authReturnTo, replace: true });
      } else {
        clearConsumedHomeAuthSearch();
      }
      return;
    }

    window.location.replace(createLoginHref(authReturnTo ?? undefined));
  }, [authReturnTo, isAuthenticated, isLoading, navigate, shouldStartLoginRedirect]);

  const authError =
    authStateError ??
    routeError ??
    (sessionRecoveryFailed ? t('home.authError.sessionExpired') : null) ??
    (error ? t('home.authError.sessionLoadFailed') : null);
  const authErrorLoginHref =
    !isAuthenticated && authError ? createLoginHref(authReturnTo ?? undefined) : null;
  const heroLoginHref = createLoginHref(authReturnTo ?? undefined);
  const isAnonymousHome = !isAuthenticated;
  const showAuthenticatedHero = isAuthenticated || (isLoading && initiallyAuthenticated);
  const showKasselWelcome = showAuthenticatedHero && branding === 'kassel-dialog';
  return (
    <div className="flex min-h-full flex-col bg-background text-foreground">
      <section className="bg-[radial-gradient(circle_at_top,_rgba(0,90,158,0.18),_transparent_34%),linear-gradient(to_bottom,_rgba(241,246,252,0.98),_rgba(255,255,255,0.99)_44%,_rgb(var(--background))_100%)] dark:bg-[radial-gradient(circle_at_top,_rgba(74,132,188,0.22),_transparent_30%),linear-gradient(to_bottom,_rgba(10,16,24,1),_rgba(13,20,30,0.98)_38%,_rgb(var(--background))_100%)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 pb-16 pt-16 sm:pb-20 sm:pt-20">
          <div
            className={
              showAuthenticatedHero
                ? 'flex flex-col gap-6 lg:max-w-3xl'
                : 'flex flex-col items-center gap-8 rounded-[2rem] border border-border/50 bg-background/80 px-6 py-10 text-center shadow-[0_24px_70px_rgba(0,90,158,0.1)] backdrop-blur-sm dark:border-border/60 dark:bg-card/75 dark:shadow-[0_30px_80px_rgba(4,16,32,0.42)] sm:px-10 sm:py-12'
            }
          >
            {!showKasselWelcome && (
              <p className="text-xs uppercase tracking-[0.32em] text-muted-foreground">
                {showAuthenticatedHero ? t('home.hero.eyebrow') : t('home.hero.anonymousEyebrow')}
              </p>
            )}
            <div className={showAuthenticatedHero ? 'space-y-4' : 'max-w-3xl space-y-5'}>
              <StudioPageTitle
                withAccessory
                className="text-4xl tracking-tight sm:text-5xl md:text-6xl"
              >
                {appName}
              </StudioPageTitle>
              {showAuthenticatedHero ? (
                <>
                  <p className="max-w-2xl text-lg text-muted-foreground">
                    {showKasselWelcome
                      ? t('home.branding.kasselDialog.welcome')
                      : t('home.hero.subtitle')}
                  </p>
                  {!showKasselWelcome && (
                    <p className="max-w-2xl text-sm text-muted-foreground">{t('home.hero.body')}</p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-lg text-foreground sm:text-xl dark:text-foreground/95">
                    {t(brandingProfile.anonymousSubtitleKey)}
                  </p>
                  <p className="mx-auto max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                    {t(brandingProfile.anonymousBodyKey)}
                  </p>
                </>
              )}
            </div>
            {!isAuthenticated && !isLoading ? (
              <AnonymousHeroActions
                loginHref={heroLoginHref}
                loginWithDevAuth={isDevAuthAvailable ? loginWithDevAuth : undefined}
              />
            ) : null}
            {isAnonymousHome && !isLoading && isDevAuthAvailable ? (
              <DevAuthPrompt
                showDevLoginPrompt={showDevLoginPrompt}
                loginWithDevAuth={loginWithDevAuth}
              />
            ) : null}
            {authError ? (
              <HomeAuthErrorBanner
                authError={authError}
                authDiagnosticSnapshot={authDiagnosticSnapshot}
                authErrorLoginHref={authErrorLoginHref}
              />
            ) : null}
          </div>
        </div>
      </section>

      {isLoading ? (
        <section className="mx-auto grid min-h-24 max-w-6xl place-items-center px-6">
          <StudioLoadingState>{t('home.session.loading')}</StudioLoadingState>
        </section>
      ) : isAuthenticated ? (
        <section className="mx-auto max-w-6xl px-6 py-12">
          <HomeActionCards user={user} />
        </section>
      ) : null}

      <footer className="mt-auto flex justify-center px-6 py-8">
        <HomeOpenSourceClaim />
      </footer>
    </div>
  );
};
