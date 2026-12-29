import type {
  WasteCityRecord,
  WasteCollectionLocationRecord,
  WasteRegionRecord,
} from '@sva/waste-management-contracts';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, cn } from '@sva/studio-ui-react';
import type {
  CoverageTourChoices,
  WasteLocationFractionCoverageIssue,
} from './waste-management.location-fraction-coverage.js';
import { createCityOptionLabels } from './waste-management.address-option-labels.js';
import { WastePendingSaveButton } from './waste-management.pending-save-button.js';
import { StatusNotice, type StatusMessage } from './waste-management.page.support.js';
import type { useCoverageTablePage } from './use-waste-location-coverage-check.js';
import { WastePanelTableBottomBar } from './waste-management.table-frame.js';

const prefix = 'masterData.locationsWorkspace.coverage';
export type CoverageResult = Readonly<{
  fractionId: string;
  issues: readonly WasteLocationFractionCoverageIssue[];
  checkedLocationCount: number;
  includeDrafts: boolean;
}>;

export const CoverageResultsToolbar = ({
  result,
  showAll,
  onShowAll,
  onEnd,
  canEnd,
}: {
  result: CoverageResult | null;
  showAll: boolean;
  onShowAll: (showAll: boolean) => void;
  onEnd: () => void;
  canEnd: boolean;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const missing = result?.issues.filter(({ kind }) => kind === 'missing').length ?? 0;
  const issues = result?.issues.length ?? 0;
  const status =
    result &&
    (result.checkedLocationCount === 0
      ? pt(`${prefix}.noActiveLocations`)
      : issues
        ? pt(`${prefix}.summary`, {
            checked: result.checkedLocationCount,
            missing,
            incomplete: issues - missing,
          })
        : pt(`${prefix}.complete`, { value: result.checkedLocationCount }));
  return (
    <div className="space-y-3 border-b border-border-subtle px-4 pt-3">
      <h3 className="font-semibold">{pt('masterData.collectionLocations.title')}</h3>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {status}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {result ? (
          <div className="flex flex-wrap gap-2">
            {([false, true] as const).map((all) => (
              <Button
                key={String(all)}
                type="button"
                variant="tertiary"
                aria-pressed={showAll === all}
                className={cn(
                  'rounded-none border-b-2 border-transparent',
                  showAll === all && 'border-primary text-primary'
                )}
                onClick={() => onShowAll(all)}
              >
                {all
                  ? pt(`${prefix}.allChecked`, { value: result.checkedLocationCount })
                  : pt(`${prefix}.openFindings`, { value: issues })}
              </Button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <Button type="button" variant="tertiary" onClick={onEnd} disabled={!canEnd}>
          {pt(`${prefix}.endCheck`)}
        </Button>
      </div>
    </div>
  );
};

const CoverageSaveActions = ({
  count,
  waiting,
  saving,
  message,
  onDiscard,
  onSave,
}: {
  count: number;
  waiting: boolean;
  saving: boolean;
  message: StatusMessage | null;
  onDiscard: () => void;
  onSave: () => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  if (!count && !message) return null;
  return (
    <div className="space-y-2 border-t border-border-subtle px-4 py-3">
      <StatusNotice message={message} />
      {count ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-primary" aria-live="polite">
            {pt(count === 1 ? `${prefix}.stagedOne` : `${prefix}.staged`, { value: count })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="tertiary" disabled={saving} onClick={onDiscard}>
              {pt(`${prefix}.discardAssignments`)}
            </Button>
            <WastePendingSaveButton
              type="button"
              saving={saving}
              disabled={waiting}
              onClick={onSave}
              label={pt(count === 1 ? `${prefix}.saveAssignment` : `${prefix}.saveAssignments`, {
                value: count,
              })}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};

const collectCoverageLocalities = (
  cities: readonly WasteCityRecord[],
  locations: readonly WasteCollectionLocationRecord[],
  issues: readonly WasteLocationFractionCoverageIssue[],
  labels: ReadonlyMap<string, string>
) => {
  const issuesByLocation = new Map(issues.map(({ locationId, kind }) => [locationId, kind]));
  const localities = cities.map(({ id, name }) => ({
    id,
    label: labels.get(id) ?? name,
    activeCount: 0,
    missingCount: 0,
    incompleteCount: 0,
  }));
  const byCity = new Map(localities.map((locality) => [locality.id, locality]));
  for (const location of locations) {
    if (!location.active) continue;
    const locality = byCity.get(location.cityId);
    if (!locality) continue;
    locality.activeCount += 1;
    const kind = issuesByLocation.get(location.id);
    if (kind === 'missing') locality.missingCount += 1;
    if (kind === 'incomplete') locality.incompleteCount += 1;
  }
  localities.sort((left, right) => left.label.localeCompare(right.label, 'de'));
  return localities;
};

const CoverageLocalities = ({
  cities,
  regions,
  locations,
  issues,
}: Readonly<{
  cities: readonly WasteCityRecord[];
  regions: readonly WasteRegionRecord[];
  locations: readonly WasteCollectionLocationRecord[];
  issues: readonly WasteLocationFractionCoverageIssue[];
}>) => {
  const pt = usePluginTranslation('wasteManagement');
  const labels = createCityOptionLabels(
    cities,
    regions,
    pt('masterData.locationsWorkspace.table.regionUnavailable')
  );
  const localities = collectCoverageLocalities(cities, locations, issues, labels);

  return (
    <details className="rounded-md border border-border-subtle bg-card">
      <summary className="cursor-pointer px-3 py-2 font-medium">
        {pt(`${prefix}.localityTitle`)}
      </summary>
      <ul className="divide-y divide-border-subtle">
        {localities.map(({ id, label, activeCount, missingCount, incompleteCount }) => {
          const assignedCount = activeCount - missingCount - incompleteCount;
          const status =
            activeCount === 0
              ? 'localityNoActiveLocations'
              : missingCount === activeCount
                ? 'localityMissing'
                : assignedCount === activeCount
                  ? 'localityComplete'
                  : 'localityPartial';
          return (
            <li key={id} className="flex flex-wrap gap-x-3 px-3 py-2">
              <span className="font-medium">{label}</span>
              <span className="text-sm text-muted-foreground">
                {pt(`${prefix}.${status}`, { assigned: assignedCount, total: activeCount })}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
};

export const CoverageResultsFooter = ({
  result,
  cities,
  regions,
  page,
  message,
  saving,
  canAssign,
  choices,
  onDiscard,
  onSave,
}: {
  result: CoverageResult | null;
  cities?: readonly WasteCityRecord[];
  regions?: readonly WasteRegionRecord[];
  page: ReturnType<typeof useCoverageTablePage>;
  message: StatusMessage | null;
  saving: boolean;
  canAssign: boolean;
  choices: CoverageTourChoices;
  onDiscard: () => void;
  onSave: () => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const validCount = result?.issues.filter(({ locationId }) => choices.has(locationId)).length;
  return (
    <>
      {result && page.pageCount > 1 ? (
        <WastePanelTableBottomBar pt={pt} {...page.pagination} />
      ) : null}
      <CoverageSaveActions
        count={choices.size}
        waiting={!canAssign || validCount !== choices.size}
        saving={saving}
        message={message}
        onDiscard={onDiscard}
        onSave={onSave}
      />
      {result && cities?.length ? (
        <CoverageLocalities
          cities={cities}
          regions={regions ?? []}
          locations={page.locations}
          issues={result.issues}
        />
      ) : null}
    </>
  );
};
