import { formatDateTimeInEditorTimeZone, usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  ContentOwnershipPanel,
  StudioDestructiveActionDialog,
  StudioDetailCard,
  type ContentOwnershipPanelProps,
} from '@sva/studio-ui-react';
import { useState } from 'react';
import {
  byId,
  byNewestVersion,
  request,
  versionLabel,
  writeFailureStatus,
  type Detail,
  type Result,
  type Translator,
  type Variant,
} from './static-pages-api.js';

type OwnershipLabels = ContentOwnershipPanelProps['labels'];

const ownershipLabelKeys = [
  'title',
  'currentOwner',
  'ownerUnresolved',
  'ownerResolutionFailed',
  'account',
  'organization',
  'verificationRequired',
  'transferUnavailable',
  'transferForbidden',
  'transferAction',
  'dialogTitle',
  'dialogDescription',
  'targetOwner',
  'targetPlaceholder',
  'search',
  'loading',
  'loadError',
  'noTargets',
  'refineSearch',
  'confirmation',
  'accessWarning',
  'cancel',
  'confirm',
  'transferring',
  'success',
] as const;

function PageOwnership({
  page,
  onReload,
  pt,
}: {
  page: Detail;
  onReload: () => void;
  pt: Translator;
}) {
  const shared = usePluginTranslation('content');
  const labels = {
    ...Object.fromEntries(ownershipLabelKeys.map((key) => [key, shared('ownership.' + key)])),
    authorEffect: pt('transfer.effect'),
    transferError: shared('ownership.error'),
  } as OwnershipLabels;

  return (
    <ContentOwnershipPanel
      labels={labels}
      currentOwner={{
        principal: page.owner ?? undefined,
        displayName: page.ownerDisplayName ?? shared('ownership.noOwner'),
      }}
      supported
      canTransfer={page.canTransfer}
      loadTargets={({ type, page: targetPage, search }) =>
        request(
          '/' +
            page.id +
            '/targets?' +
            new URLSearchParams({
              type,
              page: String(targetPage),
              ...(search ? { q: search } : {}),
            })
        )
      }
      onTransfer={async (target) => {
        const result = await request<Result>('/' + page.id + '/transfer', {
          method: 'POST',
          body: target.principal,
        });
        if (result.status !== 'transferred') throw new Error('transfer_failed');
        onReload();
      }}
    />
  );
}

function VariantList({
  variants,
  pending,
  select,
  pt,
}: {
  variants: Variant[];
  pending: boolean;
  select: (id: string) => Promise<void>;
  pt: Translator;
}) {
  return (
    <StudioDetailCard title={pt('sections.variants')}>
      <ul className="divide-y divide-border-subtle">
        {variants.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="font-medium">{versionLabel(item.version, pt)}</p>
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer">{pt('fields.technical')}</summary>
                <dl>
                  <dt>{pt('fields.mainserverId')}</dt>
                  <dd>{item.id}</dd>
                  <dt>{pt('fields.createdAt')}</dt>
                  <dd>
                    {item.createdAt
                      ? (formatDateTimeInEditorTimeZone(item.createdAt) ?? item.createdAt)
                      : '–'}
                  </dd>
                  <dt>{pt('fields.updatedAt')}</dt>
                  <dd>
                    {item.updatedAt
                      ? (formatDateTimeInEditorTimeZone(item.updatedAt) ?? item.updatedAt)
                      : '–'}
                  </dd>
                </dl>
              </details>
            </div>
            {item.canDelete ? (
              <Button
                type="button"
                variant="tertiary"
                disabled={pending}
                onClick={() => void select(item.id)}
              >
                {pt('actions.delete')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </StudioDetailCard>
  );
}

function fallbackVariant(selected: Detail | undefined, variants: Variant[]) {
  return (
    selected &&
    [...variants]
      .sort(byNewestVersion)
      .find(
        (item) =>
          item.id !== selected.id &&
          (selected.version === null
            ? item.version === null
            : item.version === null || byNewestVersion(item, selected) > 0)
      )
  );
}

export function StaticPagesManagement({
  page,
  variants,
  onReload,
  onDeleted,
  pt,
}: {
  page: Detail;
  variants: Variant[];
  onReload: () => void;
  onDeleted: (id: string, reconciliationRequired?: boolean) => void;
  pt: Translator;
}) {
  const shared = usePluginTranslation('content');
  const [selected, setSelected] = useState<Detail>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const select = async (id: string) => {
    setPending(true);
    setError(undefined);
    try {
      setSelected(id === page.id ? page : await byId(id));
    } catch {
      setError(pt('error'));
    } finally {
      setPending(false);
    }
  };
  const remove = async () => {
    if (!selected || pending) return;
    setPending(true);
    try {
      const result = await request<Result>('/' + selected.id, {
        method: 'DELETE',
        body: { baseline: selected.fingerprint },
      });
      if (result.status !== 'deleted') setError(pt('outcome.' + result.status));
      else {
        const id = selected.id;
        setSelected(undefined);
        onDeleted(id, result.reconciliationRequired);
      }
    } catch (error) {
      setError(pt('outcome.' + writeFailureStatus(error)));
    } finally {
      setPending(false);
    }
  };

  const alternative = fallbackVariant(selected, variants);
  return (
    <div className="space-y-5">
      <PageOwnership page={page} onReload={onReload} pt={pt} />
      <VariantList variants={variants} pending={pending} select={select} pt={pt} />
      {error && !selected ? <p role="alert">{error}</p> : null}
      <StudioDestructiveActionDialog
        open={Boolean(selected)}
        title={pt('delete.title', { version: versionLabel(selected?.version ?? null, pt) })}
        description={
          alternative
            ? pt('delete.fallback', { version: versionLabel(alternative.version, pt) })
            : pt('delete.missing')
        }
        confirmLabel={pt('actions.delete')}
        pendingLabel={pt('delete.pending')}
        cancelLabel={shared('ownership.cancel')}
        pending={pending}
        confirmDisabled={Boolean(error)}
        errorMessage={error}
        onConfirm={() => void remove()}
        onCancel={() => {
          setSelected(undefined);
          setError(undefined);
        }}
      />
    </div>
  );
}
