import { IconChevronRight as ChevronRight } from '@tabler/icons-react';
import { Link, useLocation } from '@tanstack/react-router';
import { normalizePackageSearch } from '@sva/routing/route-search';
import { readStudioContentListReturn } from '@sva/studio-ui-react';

import { t } from '../i18n';
import { resolveBreadcrumbItems } from '../lib/breadcrumbs';

type AppBreadcrumbsProps = Readonly<{
  pathname: string;
}>;

export function AppBreadcrumbs({ pathname }: AppBreadcrumbsProps) {
  const items = resolveBreadcrumbItems(pathname);
  const location = useLocation();
  const origin = readStudioContentListReturn(location.state);

  return (
    <nav aria-label={t('shell.breadcrumbs.ariaLabel')}>
      <ol className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const href = item.href === '/admin/static-pages' && origin ? '/admin/content' : item.href;
          const returnsToStaticPages = href === '/admin/static-pages';
          const contentListReturn = href === '/admin/content' ? origin : undefined;

          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-2">
              {index > 0 ? <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
              {href && !isLast ? (
                <Link
                  to={href}
                  search={
                    item.href === '/modules'
                      ? normalizePackageSearch(location.search ?? {})
                      : returnsToStaticPages
                        ? true
                        : (contentListReturn?.search ?? item.search)
                  }
                  state={
                    returnsToStaticPages
                      ? (previous) => previous
                      : (previous) => ({ ...previous, contentListReturn })
                  }
                  className="animate-breadcrumb-slide min-w-0 break-words transition-colors duration-200 hover:text-foreground"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={
                    isLast
                      ? 'min-w-0 break-words font-medium text-foreground'
                      : 'min-w-0 break-words'
                  }
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
