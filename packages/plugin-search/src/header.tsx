import { useEffect, useState } from 'react';
import { useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { IconSearch } from '@tabler/icons-react';
import { Button, Input, useStudioTableQuery } from '@sva/studio-ui-react';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { parseSearchQuery } from './search-contract.js';

const readSearchAvailability = async (signal: AbortSignal): Promise<boolean> => {
  const response = await fetch('/api/v1/plugins/search/availability', {
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  });
  if (!response.ok) return false;
  const payload = (await response.json()) as { available?: unknown } | null;
  return payload?.available === true;
};

export const SearchHeader = ({ onSearch }: { readonly onSearch: (q: string) => void }) => {
  const pt = usePluginTranslation('search');
  const search = useSearch({ strict: false });
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();
  const activeQuery =
    pathname === '/plugins/search' && typeof search.q === 'string' ? search.q : '';
  const [q, setQuery] = useState(activeQuery);
  const { data: available, error, refetch } = useStudioTableQuery(
    ['interfaces', 'search-availability'],
    readSearchAvailability
  );
  useEffect(() => setQuery(activeQuery), [activeQuery]);
  useEffect(() => {
    const recheckAvailability = () => void refetch();
    window.addEventListener('focus', recheckAvailability);
    return () => window.removeEventListener('focus', recheckAvailability);
  }, [refetch]);
  if (available !== true || error) return null;

  return (
    <form
      role="search"
      aria-label={pt('headerLandmark')}
      className="relative w-full min-w-0"
      onSubmit={(event) => {
        event.preventDefault();
        if (pathname === '/plugins/search') {
          void navigate({
            to: '/plugins/search' as never,
            search: { ...parseSearchQuery(search), q: q.trim(), page: 1 } as never,
          });
        } else onSearch(q.trim());
      }}
    >
      <Input
        type="search"
        value={q}
        onChange={(event) => setQuery(event.target.value)}
        maxLength={250}
        placeholder={pt('prompt')}
        aria-label={pt('prompt')}
        className="min-w-0 rounded-full bg-surface-inset pr-12"
      />
      <Button
        type="submit"
        size="icon"
        variant="tertiary"
        aria-label={pt('submit')}
        className="absolute inset-y-0 right-0 rounded-full"
      >
        <IconSearch aria-hidden="true" className="h-5 w-5" />
      </Button>
    </form>
  );
};
