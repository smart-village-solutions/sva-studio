import type {
  WasteCityRecord,
  WasteCollectionLocationRecord,
  WasteFractionRecord,
  WasteLocationTourLinkRecord,
  WasteRegionRecord,
  WasteTourRecord,
} from '@sva/waste-management-contracts';
import {
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import { StudioLoadingState, useStudioEditorLeaveGuard } from '@sva/studio-ui-react';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';

import { CoverageFields } from './waste-management.location-fraction-coverage-check.form.js';
import {
  CoverageResultsFooter,
  CoverageResultsToolbar,
} from './waste-management.location-fraction-coverage-check.parts.js';
import {
  CoverageTableHeader,
  CoverageTableRow,
} from './waste-management.location-fraction-coverage-check.items.js';
import { useCoverageCheckForm, useCoverageTablePage } from './use-waste-location-coverage-check.js';
import type { WasteLocationCoverageDataStatus } from './use-waste-master-data-state.js';
import {
  filterPendingCoverageChoices,
  type CoverageAssignment,
  type CoverageSaveOutcome,
  type CoverageTourChoices,
} from './waste-management.location-fraction-coverage.js';
import type {
  LocationCoverageTableView,
  WasteMasterDataLocationsTableMaps,
  WasteMasterDataLocationsTableProps,
} from './waste-management.master-data-locations-table.types.js';

const prefix = 'masterData.locationsWorkspace.coverage';
export type CoverageCheckProps = Readonly<{
  locations: readonly WasteCollectionLocationRecord[];
  cities?: readonly WasteCityRecord[];
  regions?: readonly WasteRegionRecord[];
  fractions: readonly WasteFractionRecord[];
  fractionsStatus?: WasteLocationCoverageDataStatus;
  toursStatus?: WasteLocationCoverageDataStatus;
  tours: readonly WasteTourRecord[];
  links: readonly WasteLocationTourLinkRecord[];
}>;

type CoverageWorkspaceProps = CoverageCheckProps &
  Pick<WasteMasterDataLocationsTableProps, 'getLocationLabel' | 'search' | 'onOpenEditTour'> & {
    readonly open: boolean;
    readonly onEnd: () => void;
    readonly maps: WasteMasterDataLocationsTableMaps;
    readonly contextKey?: string | null;
    readonly saving: boolean;
    readonly onSave?: (
      coverage: CoverageAssignment,
      choices: CoverageTourChoices,
      contextKey: string
    ) => Promise<CoverageSaveOutcome>;
    readonly onOpenEditLocation: (
      location: WasteCollectionLocationRecord,
      coverage: CoverageAssignment
    ) => void;
    readonly children: (form: ReactNode, view: LocationCoverageTableView | undefined) => ReactNode;
  };

const useCoverageFractions = (fractions: CoverageCheckProps['fractions']) => {
  const { instanceId } = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  return useMemo(
    () =>
      instanceId === 'bb-prignitz'
        ? fractions.filter(({ name }) => name.trim() !== 'Schadstoffmobil')
        : fractions,
    [instanceId, fractions]
  );
};

const outcomeText = {
  saved: 'masterData.collectionLocations.bulk.messages.assignSuccess',
  forbidden: 'masterData.collectionLocations.bulk.messages.assignForbidden',
  failed: `${prefix}.assignmentIncomplete`,
};

const useCoverageChoices = (
  props: CoverageWorkspaceProps,
  result: ReturnType<typeof useCoverageCheckForm>['result']
) => {
  const pt = usePluginTranslation('wasteManagement');
  const [choices, setChoices] = useState<CoverageTourChoices>(() => new Map());
  const [outcome, setOutcome] = useState<CoverageSaveOutcome | null>(null);
  const [choiceContext, setChoiceContext] = useState(props.contextKey);
  if (choiceContext !== props.contextKey) {
    setChoiceContext(props.contextKey);
    setChoices(new Map());
    setOutcome(null);
  }
  const links = useMemo(
    () => new Set(props.links.map(({ locationId, tourId }) => `${locationId}:${tourId}`)),
    [props.links]
  );
  const pending = useMemo(
    () => filterPendingCoverageChoices(choices, links, result?.issues),
    [choices, links, result]
  );
  useEffect(() => {
    if (pending.size !== choices.size) setChoices(pending);
  }, [pending, choices.size]);
  const discard = () => setChoices(new Map());
  const clear = () => {
    discard();
    setOutcome(null);
  };
  const choose = (locationId: string, tourId: string) => {
    if (!props.contextKey || props.saving) return;
    setOutcome(null);
    setChoices((prev) => {
      const next = new Map(prev);
      if (tourId) next.set(locationId, { id: crypto.randomUUID(), tourId });
      else next.delete(locationId);
      return next;
    });
  };
  const save = async (): Promise<boolean> => {
    if (!result || !props.contextKey || !props.onSave || props.saving || !pending.size)
      return false;
    const issues = result.issues.filter(({ locationId }) => pending.has(locationId));
    setOutcome(null);
    const response = await props.onSave({ ...result, issues }, pending, props.contextKey);
    setOutcome(response);
    if (response === 'saved') discard();
    return response === 'saved';
  };
  useStudioEditorLeaveGuard({
    enabled: props.open,
    hasUnsavedChanges: pending.size > 0 || props.saving,
    onSave: save,
    onDiscard: discard,
  });
  const message = outcome
    ? {
        kind: outcome === 'saved' ? ('success' as const) : ('error' as const),
        text: pt(outcomeText[outcome]),
      }
    : null;
  return { pending, choose, save, clear, discard, message };
};

const coverageView = ({
  props,
  form,
  page,
  draft,
  end,
  locked,
}: {
  props: CoverageWorkspaceProps;
  form: ReturnType<typeof useCoverageCheckForm>;
  page: ReturnType<typeof useCoverageTablePage>;
  draft: ReturnType<typeof useCoverageChoices>;
  end: () => void;
  locked: boolean;
}): LocationCoverageTableView => {
  const result = form.result;
  const canAssign = Boolean(props.contextKey && props.onSave);
  const scope = {
    ...props,
    canAssign,
    choices: draft.pending,
    onChoose: draft.choose,
    onEditLocation: props.onOpenEditLocation,
  };
  return {
    toolbar: (
      <CoverageResultsToolbar
        result={result}
        showAll={page.showAll}
        onShowAll={page.show}
        onEnd={end}
        canEnd={!locked}
      />
    ),
    rows: (
      <>
        <CoverageTableHeader sort={page.sort} onSort={page.orderBy} canAssign={canAssign} />
        <tbody>
          {result &&
            page.rows.map((row) => (
              <CoverageTableRow key={row.location.id} row={row} coverage={result} {...scope} />
            ))}
          {form.checking ? <CoverageLoadingRow colSpan={canAssign ? 6 : 5} /> : null}
        </tbody>
      </>
    ),
    footer: (
      <CoverageResultsFooter
        result={result}
        cities={props.cities}
        regions={props.regions}
        page={page}
        message={draft.message}
        saving={props.saving}
        canAssign={canAssign}
        choices={draft.pending}
        onDiscard={draft.discard}
        onSave={() => void draft.save()}
      />
    ),
  };
};

const CoverageLoadingRow = ({ colSpan }: { colSpan: number }) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <tr>
      <td colSpan={colSpan}>
        <StudioLoadingState>{pt(`${prefix}.checking`)}</StudioLoadingState>
      </td>
    </tr>
  );
};

export const WasteLocationFractionCoverageCheck = (props: CoverageWorkspaceProps) => {
  const fractions = useCoverageFractions(props.fractions);
  const form = useCoverageCheckForm({ ...props, fractions });
  const draft = useCoverageChoices(props, form.result);
  const page = useCoverageTablePage(props.locations, props.maps, form.result?.issues);
  const locked = draft.pending.size > 0 || props.saving;
  const end = () => {
    form.reset();
    draft.clear();
    page.show(false);
    props.onEnd();
  };
  return props.children(
    props.open ? (
      <CoverageFields
        form={form}
        fractions={fractions}
        fractionsStatus={props.fractionsStatus}
        toursStatus={props.toursStatus}
        locked={locked}
        onRunCheck={(event) => {
          page.show(false);
          form.runCheck(event);
        }}
      />
    ) : null,
    props.open && form.active ? coverageView({ props, form, page, draft, end, locked }) : undefined
  );
};
