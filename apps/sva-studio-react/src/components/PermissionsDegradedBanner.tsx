import React from 'react';
import { IconAlertTriangle as AlertTriangle, IconX as X, IconRefresh as RefreshCw } from '@tabler/icons-react';
import { Button } from '@sva/studio-ui-react';
import { t } from '../i18n';
import { useAuth } from '../providers/auth-provider';
import { useEffectiveAccess } from '../providers/effective-access-provider';

export const PermissionsDegradedBanner = () => {
  const { permissionsDegraded, refreshSession, isLoading } = useAuth();
  const effectiveAccess = useEffectiveAccess();
  const effectiveAccessDegraded = effectiveAccess.snapshot.status === 'error';
  const isDegraded = permissionsDegraded || effectiveAccessDegraded;
  const [dismissed, setDismissed] = React.useState(false);
  const [isRetrying, setIsRetrying] = React.useState(false);

  // Wenn der Nutzer Berechtigungen neu lädt und sie jetzt ok sind, Banner ausblenden.
  React.useEffect(() => {
    if (!isDegraded) {
      setDismissed(false);
    }
  }, [isDegraded]);

  if (!isDegraded || dismissed || isLoading) {
    return null;
  }

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      if (permissionsDegraded) {
        await refreshSession();
      }
      if (effectiveAccessDegraded) {
        effectiveAccess.retry();
      }
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 sm:grid-cols-[auto_minmax(0,1fr)_auto] dark:text-amber-200"
    >
      <AlertTriangle
        aria-hidden="true"
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
      />
      <span>{t('shell.permissionsDegraded.message')}</span>
      <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-3">
        <Button
          variant="tertiary"
          size="sm"
          disabled={isRetrying}
          onClick={() => void handleRetry()}
          className="h-auto gap-1.5 px-2 py-1 text-amber-800 hover:bg-amber-500/20 hover:text-amber-900 dark:text-amber-200 dark:hover:text-amber-100"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin' : ''}`}
          />
          {t('shell.permissionsDegraded.retry')}
        </Button>
        <Button
          variant="tertiary"
          size="sm"
          aria-label={t('shell.permissionsDegraded.dismiss')}
          onClick={() => setDismissed(true)}
          className="h-auto p-1 text-amber-800 hover:bg-amber-500/20 hover:text-amber-900 dark:text-amber-200 dark:hover:text-amber-100"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
};
