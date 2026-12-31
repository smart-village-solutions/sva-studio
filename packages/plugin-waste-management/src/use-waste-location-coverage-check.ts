import { isCalendarDate, readSessionAccessSnapshot } from '@sva/plugin-sdk';
import { useEffect, useState, type FormEvent } from 'react';

import type { WasteCollectionLocationRecord } from '@sva/waste-management-contracts';
import { createPagedItems, type WastePageSize } from './pagination-search-params.js';
import type {
  CoverageRow,
  CoverageSort,
} from './waste-management.location-fraction-coverage-check.items.js';
import type { WasteMasterDataLocationsTableMaps } from './waste-management.master-data-locations-table.types.js';
import { resolveLocationRowProjection } from './waste-management.master-data-locations-table.views.row.js';
import type { CoverageCheckProps } from './waste-management.location-fraction-coverage-check.js';
import type { CoverageResult } from './waste-management.location-fraction-coverage-check.parts.js';
import {
  checkLocationFractionCoverage,
  needsCoverageScheduling,
  type WasteLocationFractionCoverageIssue,
} from './waste-management.location-fraction-coverage.js';
import {
  getWasteManagementSchedulingOverview,
  type WasteManagementSchedulingOverview,
} from './waste-management.api.js';

const getCoverageErrorKey = (fractionId: string, startDate: string, endDate: string) => {
  const key = 'masterData.locationsWorkspace.coverage';
  if (!fractionId || !startDate || !endDate) return `${key}.required`;
  if (!isCalendarDate(startDate) || !isCalendarDate(endDate)) return `${key}.invalidDate`;
  return endDate < startDate ? `${key}.invalidDateRange` : null;
};

const hasCoverageSchedule = (schedule: WasteManagementSchedulingOverview) =>
  Array.isArray(schedule.tourDateShifts) &&
  Array.isArray(schedule.globalDateShifts) &&
  Array.isArray(schedule.holidayRules);

type CoverageCriteria = Pick<CoverageResult, 'fractionId' | 'includeDrafts'> & {
  startDate: string;
  endDate: string;
};

const useCoverageResult = (
  { locations, tours, links, fractionsStatus = 'ready', toursStatus = 'ready' }: CoverageCheckProps,
  criteria: CoverageCriteria | null
) => {
  const [computed, setComputed] = useState<{
    result: CoverageResult;
    criteria: CoverageCriteria;
    locations: typeof locations;
    tours: typeof tours;
    links: typeof links;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const ready = fractionsStatus === 'ready' && toursStatus === 'ready';
  useEffect(() => {
    setComputed(null);
    setScheduleError(null);
    setChecking(false);
    if (!criteria || !ready) return;
    const input = { ...criteria, locations, tours, links };
    let current = true;
    const access = readSessionAccessSnapshot();
    const isCurrent = () => current && readSessionAccessSnapshot() === access;
    const apply = (scheduling?: WasteManagementSchedulingOverview) => {
      if (!isCurrent()) return;
      setComputed({
        criteria,
        locations,
        tours,
        links,
        result: {
          ...criteria,
          issues: checkLocationFractionCoverage({ ...input, scheduling }),
          checkedLocationCount: locations.filter(({ active }) => active).length,
        },
      });
    };
    if (needsCoverageScheduling(input)) {
      setChecking(true);
      void getWasteManagementSchedulingOverview({ fresh: true })
        .then((scheduling) => {
          if (!hasCoverageSchedule(scheduling)) throw new Error('incomplete_coverage_schedule');
          apply(scheduling);
        })
        .catch(() => {
          if (isCurrent())
            setScheduleError('masterData.locationsWorkspace.coverage.schedulingLoadError');
        })
        .finally(() => {
          if (current) setChecking(false);
        });
    } else {
      apply();
    }
    return () => {
      current = false;
    };
  }, [criteria, locations, tours, links, ready]);
  const result =
    ready &&
    computed?.criteria === criteria &&
    computed.locations === locations &&
    computed.tours === tours &&
    computed.links === links
      ? computed.result
      : null;
  return { result, checking, scheduleError };
};

const useCoverageDates = () => {
  const [year, setYear] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const changeYear = (value: string) => {
    setYear(value);
    const valid = /^(20\d{2}|2100)$/.test(value);
    setStartDate(valid ? `${value}-01-01` : '');
    setEndDate(valid ? `${value}-12-31` : '');
  };
  const changeStartDate = (value: string) => {
    setYear('');
    setStartDate(value);
  };
  const changeEndDate = (value: string) => {
    setYear('');
    setEndDate(value);
  };
  return { year, startDate, endDate, changeStartDate, changeEndDate, changeYear };
};

export const useCoverageCheckForm = (props: CoverageCheckProps) => {
  const [selectedFractionId, setFractionId] = useState('');
  const fractionId = props.fractions.some((fraction) => fraction.id === selectedFractionId)
    ? selectedFractionId
    : '';
  const { year, startDate, endDate, changeStartDate, changeEndDate, changeYear } =
    useCoverageDates();
  const [includeDrafts, setIncludeDrafts] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [requested, setRequested] = useState<CoverageCriteria | null>(null);
  const criteria =
    requested?.fractionId === fractionId &&
    requested.startDate === startDate &&
    requested.endDate === endDate &&
    requested.includeDrafts === includeDrafts
      ? requested
      : null;
  const { result, checking, scheduleError } = useCoverageResult(props, criteria);
  useEffect(() => {
    if ((props.fractionsStatus ?? 'ready') === 'ready' && selectedFractionId && !fractionId) {
      setFractionId('');
    }
    if (requested && !criteria) setRequested(null);
  }, [criteria, fractionId, props.fractionsStatus, requested, selectedFractionId]);

  const reset = () => {
    setRequested(null);
    setErrorKey(null);
  };
  const runCheck = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextError = getCoverageErrorKey(fractionId, startDate, endDate);
    setErrorKey(nextError);
    setRequested(nextError ? null : { fractionId, startDate, endDate, includeDrafts });
  };
  return {
    fractionId,
    setFractionId,
    year,
    startDate,
    changeStartDate,
    endDate,
    changeEndDate,
    includeDrafts,
    setIncludeDrafts,
    errorKey: errorKey ?? scheduleError,
    active: criteria !== null,
    reset,
    checking,
    result,
    changeYear,
    runCheck,
  };
};

const coverageCollator = new Intl.Collator('de', { numeric: true });

const coverageRowSortValue = (
  row: CoverageRow,
  field: CoverageSort['field'],
  maps: WasteMasterDataLocationsTableMaps
) => {
  const address = resolveLocationRowProjection(row.location, maps);
  switch (field) {
    case 'city':
      return address.cityName ?? '';
    case 'address':
      return [address.streetName, address.houseNumberName].filter(Boolean).join(' ');
    case 'status':
      return row.issue?.kind === 'missing' ? '0' : row.issue?.kind === 'incomplete' ? '1' : '2';
    case 'gap':
      return row.issue?.gaps[0]?.startDate ?? '';
    case 'tours':
      return address.linkedTours.map(({ name }) => name).join(', ');
  }
};

export const useCoverageTablePage = (
  locations: readonly WasteCollectionLocationRecord[],
  maps: WasteMasterDataLocationsTableMaps,
  issues: readonly WasteLocationFractionCoverageIssue[] = []
) => {
  const [showAll, setShowAll] = useState(false);
  const [sort, setSort] = useState<CoverageSort>({ field: 'city', direction: 'asc' });
  const [page, onPageChange] = useState(1);
  const [pageSize, setPageSize] = useState<WastePageSize>(25);
  const issuesById = new Map(issues.map((issue) => [issue.locationId, issue]));
  const rows = locations
    .filter(({ active, id }) => active && (showAll || issuesById.has(id)))
    .map((location) => ({ location, issue: issuesById.get(location.id) }))
    .map((row) => ({ row, value: coverageRowSortValue(row, sort.field, maps) }))
    .sort(
      (left, right) =>
        (sort.direction === 'asc' ? 1 : -1) * coverageCollator.compare(left.value, right.value)
    );
  const { pageCount, safePage, items } = createPagedItems({ items: rows, page, pageSize });
  return {
    locations,
    showAll,
    sort,
    pageCount,
    rows: items.map(({ row }) => row),
    show: (all: boolean) => {
      setShowAll(all);
      onPageChange(1);
    },
    orderBy: (field: CoverageSort['field']) => {
      setSort({
        field,
        direction: sort.field === field && sort.direction === 'asc' ? 'desc' : 'asc',
      });
      onPageChange(1);
    },
    pagination: {
      page: safePage,
      pageSize,
      pageCount,
      totalItems: rows.length,
      onPageChange,
      onPageSizeChange: (size: WastePageSize) => {
        setPageSize(size);
        onPageChange(1);
      },
    },
  };
};
