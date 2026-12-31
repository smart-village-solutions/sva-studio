import React from 'react';
import { Link } from '@tanstack/react-router';
import { IconHelpCircle } from '@tabler/icons-react';
import { useServerFn } from '@tanstack/react-start';
import { Button, Select, StudioField, StudioNotice } from '@sva/studio-ui-react';
import type {
  AppConfigurationDocument,
  AppConfigurationFields,
  AppVersionRange,
} from '@sva/sva-mainserver';
import { readAppConfiguration } from '../../lib/app-configuration-sync-api';
import { useOrganizationContext } from '../../hooks/use-organization-context';
import { useAuth } from '../../providers/auth-provider';
import { useEffectiveAccess } from '../../providers/effective-access-provider';
import { t } from '../../i18n';
import type { AppVersionSelection } from './-app-versions';

export const text = (key: string, variables?: Record<string, string | number>) =>
  t(`interfaces.appConfiguration.${key}`, variables);

/** Names a variant by the app versions it is delivered to. */
export const rangeLabel = (range: AppVersionRange) => {
  const label =
    range.kind === 'newest'
      ? text('versions.newest', { from: range.from ?? '' })
      : range.kind === 'range'
        ? text('versions.range', { from: range.from ?? '', to: range.to ?? '' })
        : text(`versions.${range.kind}`);
  return range.duplicate ? text('versions.duplicate', { label }) : label;
};

/** The app versions of a variant, as used inside a sentence. */
export const rangeScope = (range: AppVersionRange) =>
  range.kind === 'legacy'
    ? text('versions.scopeLegacy', { to: range.to ?? '' })
    : range.to
      ? text('versions.scopeRange', { from: range.from ?? '', to: range.to })
      : text('versions.scopeFrom', { from: range.from ?? '' });

export type ReadySelection = Extract<AppVersionSelection, { status: 'ready' }>;

/** Whether the selected variant is the single newest one, which saves without confirmation. */
export const isNewest = (version: ReadySelection) =>
  !!version.selected && version.selected === version.newest;

/**
 * True once session, organization and rights are known, and never before the first client render.
 * The server renders without rights, so the pages show only the loading state until then: no
 * hydration mismatch and no read-only page flashing before the editable one (like `-editor.tsx`).
 */
export function useAccessSettled() {
  const auth = useAuth();
  const organization = useOrganizationContext();
  const access = useEffectiveAccess();
  const known =
    !!auth.user &&
    !auth.isLoading &&
    !organization.isLoading &&
    !organization.isUpdating &&
    access.snapshot.status === 'ready';
  const [settled, setSettled] = React.useState(false);
  // Latched: a later revalidation never unmounts a form with unsaved changes.
  React.useEffect(() => {
    if (known) setSettled(true);
  }, [known]);
  return settled;
}

const lockedHelpId = 'app-version-help';

/** Version selector of the page header with the notice for the chosen variant. */
export function AppVersionHeader({
  name,
  version,
  locked,
  canWrite,
}: {
  /** The configuration file whose variants are chosen; the selector names it. */
  name: string;
  version: AppVersionSelection;
  locked: boolean;
  canWrite: boolean;
}) {
  if (version.status === 'invalid')
    return (
      <StudioNotice
        tone="error"
        role="alert"
        title={text('versions.invalidTitle', {
          versions: version.invalid.map((record) => record.version ?? '').join(', '),
        })}
        actions={
          <Link to="/app-configuration" className="font-semibold underline underline-offset-4">
            {text('versions.toConfiguration')}
          </Link>
        }
      >
        {text('versions.invalidText')}
      </StudioNotice>
    );
  if (version.status !== 'ready')
    return version.status === 'error' ? (
      <StudioNotice tone="error" role="alert" title={text('versions.loadError')} />
    ) : null;
  const { selected } = version;
  return (
    <>
      <StudioField
        id="app-version"
        label={text('versions.label')}
        description={[text('versions.file', { name }), ...(locked ? [text('versions.locked')] : [])].join(
          ' · '
        )}
        descriptionId={lockedHelpId}
        className="w-full max-w-[360px]"
      >
        <Select
          id="app-version"
          value={selected?.id ?? ''}
          disabled={locked}
          aria-describedby={lockedHelpId}
          onChange={(event) => version.select(event.target.value)}
        >
          {!selected && <option value="">{text('versions.choose')}</option>}
          {version.ranges.map((range) => (
            <option key={range.id} value={range.id}>
              {rangeLabel(range)}
            </option>
          ))}
        </Select>
      </StudioField>
      <VersionNotice version={version} locked={locked} canWrite={canWrite} />
    </>
  );
}

function VersionNotice({
  version,
  locked,
  canWrite,
}: {
  version: ReadySelection;
  locked: boolean;
  canWrite: boolean;
}) {
  const { selected, newest } = version;
  if (!selected)
    return (
      <StudioNotice tone="warning" title={text('versions.duplicateTitle')}>
        {text('versions.duplicateNewestText')}
      </StudioNotice>
    );
  if (isNewest(version))
    return (
      <StudioNotice tone="success" title={text('versions.currentTitle')}>
        {selected.kind === 'all'
          ? text('versions.currentAll')
          : text('versions.currentText', { from: selected.from ?? '' })}
      </StudioNotice>
    );
  const toNewest = newest ? (
    <Button
      type="button"
      variant="tertiary"
      disabled={locked}
      title={locked ? text('versions.locked') : undefined}
      onClick={version.selectNewest}
    >
      {text('versions.toNewest')}
    </Button>
  ) : null;
  return (
    <StudioNotice
      tone="warning"
      title={text(
        selected.duplicate
          ? 'versions.duplicateTitle'
          : version.editable
            ? 'versions.editingOlderTitle'
            : 'versions.olderTitle'
      )}
      actions={
        <>
          {canWrite && !selected.duplicate && !version.editable && (
            <Button type="button" variant="secondary" onClick={version.unlock}>
              {text('versions.editThis')}
            </Button>
          )}
          {toNewest}
        </>
      }
    >
      {selected.duplicate
        ? text('versions.duplicateText')
        : text('versions.olderText', { scope: rangeScope(selected) })}
    </StudioNotice>
  );
}

type Loaded =
  | { status: 'idle' | 'loading' | 'error' | 'missing' | 'unreadable' }
  | { status: 'rejected'; reason: string }
  | { status: 'ready'; document: AppConfigurationDocument };

/**
 * Reads the selected variant and, for the difference hints, the fields of every other variant of
 * the same file. A failing other variant only hides the hint.
 */
export function useSelectedDocument(version: AppVersionSelection) {
  const read = useServerFn(readAppConfiguration);
  const ready = version.status === 'ready' ? version : undefined;
  const selectedId = ready?.selected?.id;
  const [loaded, setLoaded] = React.useState<Loaded>({ status: 'idle' });
  const [others, setOthers] = React.useState<
    { range: AppVersionRange; fields: AppConfigurationFields }[]
  >([]);
  const otherIds = ready?.ranges
    .filter((range) => range.id !== selectedId)
    .map((range) => range.id)
    .join(',');
  React.useEffect(() => {
    if (!selectedId) return setLoaded({ status: 'idle' });
    let active = true;
    setLoaded({ status: 'loading' });
    read({ data: { id: selectedId } })
      .then((result) => {
        if (!active) return;
        const data = result.ok ? result.data : undefined;
        if (data === undefined || Array.isArray(data)) return setLoaded({ status: 'error' });
        if (data === null) return setLoaded({ status: 'missing' });
        if ('status' in data) return setLoaded({ status: 'rejected', reason: data.reason });
        // A file that is no readable JSON object has no fields (module contract, decision 9).
        setLoaded(data.fields ? { status: 'ready', document: data } : { status: 'unreadable' });
      })
      .catch(() => active && setLoaded({ status: 'error' }));
    return () => {
      active = false;
    };
  }, [read, selectedId]);
  React.useEffect(() => {
    if (!ready || !otherIds) return setOthers([]);
    let active = true;
    const ranges = ready.ranges.filter((range) => otherIds.split(',').includes(range.id));
    void Promise.all(
      ranges.map(async (range) => {
        try {
          const result = await read({ data: { id: range.id } });
          const data = result.ok ? result.data : undefined;
          return data && !Array.isArray(data) && !('status' in data) && data.fields
            ? { range, fields: data.fields }
            : undefined;
        } catch {
          return undefined;
        }
      })
    ).then((results) => {
      if (active) setOthers(results.filter((entry) => entry !== undefined));
    });
    return () => {
      active = false;
    };
    // The ranges are rebuilt on every render; the joined ids carry the identity.
  }, [read, otherIds]);
  const replace = React.useCallback(
    (document: AppConfigurationDocument) => setLoaded({ status: 'ready', document }),
    []
  );
  return { loaded, others, replace };
}

type FieldName = keyof AppConfigurationFields;

/** Projection identity used to compare a field across variants; secrets only by state. */
const comparable = (field: AppConfigurationFields[FieldName] | undefined) =>
  JSON.stringify(field ?? { state: 'missing' });

/** „In N anderen Versionen abweichend“ with the value per variant on demand. */
export function VariantDifference({
  field,
  label,
  selected,
  current,
  others,
  display,
  pick = (fields) => fields[field],
}: {
  field: FieldName;
  label: string;
  selected: AppVersionRange;
  current: AppConfigurationFields;
  others: { range: AppVersionRange; fields: AppConfigurationFields }[];
  display: (value: AppConfigurationFields[FieldName] | undefined) => string;
  /** The value compared across variants; a tile list compares one key of the same tile. */
  pick?: (fields: AppConfigurationFields) => AppConfigurationFields[FieldName] | undefined;
}) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const trigger = React.useRef<HTMLButtonElement>(null);
  // Closing removes the focused close button: focus goes back to the trigger.
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const differing = others.filter(
    (other) => comparable(pick(other.fields)) !== comparable(pick(current))
  );
  if (differing.length === 0) return null;
  return (
    <div
      className="space-y-2"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') close();
      }}
    >
      <Button
        ref={trigger}
        type="button"
        variant="tertiary"
        size="sm"
        // Wraps on narrow screens instead of running past the card (390 px).
        className="h-auto max-w-full justify-start whitespace-normal text-left"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {/* `Help` Layout=Labeled: icon and label (version selection, design 7). */}
        <IconHelpCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
        {differing.length === 1
          ? text('versions.differsOne')
          : text('versions.differsMany', { count: differing.length })}
      </Button>
      {open && (
        <div id={id} className="max-w-md space-y-2 rounded-lg border bg-surface-inset p-4 text-sm">
          <p className="font-semibold">{text('versions.differsTitle', { field: label })}</p>
          <ul className="space-y-1">
            {[{ range: selected, fields: current }, ...others].map((entry) => (
              <li key={entry.range.id}>
                {entry.range.id === selected.id
                  ? text('versions.thisVersion', { range: rangeLabel(entry.range) })
                  : rangeLabel(entry.range)}
                : {display(pick(entry.fields))}
              </li>
            ))}
          </ul>
          <Button type="button" variant="tertiary" size="sm" onClick={close}>
            {text('versions.close')}
          </Button>
        </div>
      )}
    </div>
  );
}
