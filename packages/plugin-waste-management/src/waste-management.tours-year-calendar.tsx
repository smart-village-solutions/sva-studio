import { toDatetimeLocalValue } from '@sva/plugin-sdk';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@sva/studio-ui-react';
import { resolveEditorLocale, usePluginTranslation } from '@sva/plugin-sdk';
import { isWasteTourValidityApplicable } from '@sva/waste-management-contracts';
import {
  useEffect,
  useId,
  useState,
  type Dispatch,
  type MouseEventHandler,
  type SetStateAction,
} from 'react';

import type { WasteManagementSchedulingOverview } from './waste-management.api.js';
import { calculateTourCalendarForYear } from './waste-management.tours.presentation.js';
import type { WasteTourRecord } from '@sva/waste-management-contracts';
import type { WasteManagementSearchParams } from './search-params.js';
import type { CalendarOccurrence } from './waste-management.tours-year-calendar-day.js';
import { TourYearCalendarMonth } from './waste-management.tours-year-calendar-month.js';

type TourYearCalendarTranslate = ReturnType<typeof usePluginTranslation>;

const TourYearCalendarControls = ({
  pt,
  setYear,
  year,
}: Readonly<{
  pt: TourYearCalendarTranslate;
  setYear: Dispatch<SetStateAction<number>>;
  year: number;
}>) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <Button type="button" variant="secondary" onClick={() => setYear((current) => current - 1)}>
      {pt('tours.yearCalendar.actions.previousYear')}
    </Button>
    <Badge className="w-fit self-center px-4 py-1 text-sm sm:self-auto">
      {pt('tours.yearCalendar.meta.year', { value: year })}
    </Badge>
    <Button type="button" variant="secondary" onClick={() => setYear((current) => current + 1)}>
      {pt('tours.yearCalendar.actions.nextYear')}
    </Button>
  </div>
);

const TourYearCalendarDateList = ({
  dates,
  complete,
  pt,
}: Readonly<{ dates: readonly string[]; complete: boolean; pt: TourYearCalendarTranslate }>) => (
  <div className="space-y-2 rounded-lg border border-border-subtle bg-card/50 p-4">
    <p className="text-sm font-medium">{pt('tours.yearCalendar.meta.dateListTitle')}</p>
    <div className="flex flex-wrap gap-2">
      {dates.length ? (
        dates.map((date) => (
          <Badge key={date} variant="outline">
            {date}
          </Badge>
        ))
      ) : complete ? (
        <p className="text-sm text-muted-foreground">{pt('tours.yearCalendar.meta.noDates')}</p>
      ) : null}
    </div>
  </div>
);

type TourYearCalendarDialogProps = {
  readonly open: boolean;
  readonly tour: WasteTourRecord | null;
  readonly scheduling: WasteManagementSchedulingOverview | null;
  readonly schedulingLoadState?: 'loading' | 'ready' | 'error';
  readonly search?: WasteManagementSearchParams;
  readonly canManageScheduling?: boolean;
  readonly onOpenChange: (open: boolean) => void;
};

const calendarMonths = (
  entries: ReturnType<typeof calculateTourCalendarForYear>['entries'],
  calendar: ReturnType<typeof calculateTourCalendarForYear> | null,
  pt: TourYearCalendarTranslate
) =>
  Array.from({ length: 12 }, (_, monthIndex) => {
    const highlightedDays = new Map<number, CalendarOccurrence>();
    for (const entry of entries) {
      if (Number(entry.date.slice(5, 7)) !== monthIndex + 1) continue;
      highlightedDays.set(Number(entry.date.slice(8, 10)), {
        shifted: entry.shifted,
        originalDate: entry.originalDate,
        origins: entry.origins,
      });
    }
    for (const cancellation of calendar?.cancellations ?? []) {
      if (Number(cancellation.originalDate.slice(5, 7)) !== monthIndex + 1) continue;
      const day = Number(cancellation.originalDate.slice(8, 10));
      const active = highlightedDays.get(day);
      highlightedDays.set(day, {
        ...(active ?? { shifted: false, originalDate: null, cancelledOnly: true }),
        cancellationId: cancellation.id,
      });
    }
    const emptyMessage =
      calendar?.issues.length === 0
        ? pt(
            `tours.yearCalendar.meta.${calendar.outsideValidityMonths[monthIndex] ? 'outsideValidity' : 'noDatesInMonth'}`
          )
        : undefined;
    return { monthIndex, highlightedDays, emptyMessage };
  });

const initialCalendarYear = (tour: WasteTourRecord | null): number => {
  const currentYear = Number(toDatetimeLocalValue(new Date().toISOString()).slice(0, 4));
  const startYear =
    tour?.firstDate && /^\d{4}-/.test(tour.firstDate)
      ? Number(tour.firstDate.slice(0, 4))
      : currentYear;
  return startYear <= currentYear && (!tour?.endDate || tour.endDate >= `${currentYear}-01-01`)
    ? currentYear
    : startYear;
};

const TourYearCalendarStatus = ({
  id,
  statusKey,
  loading,
  reasons,
  pt,
}: Readonly<{
  id: string;
  statusKey: string | null;
  loading: boolean;
  reasons: readonly string[];
  pt: TourYearCalendarTranslate;
}>) => (
  <div id={id} role="status" aria-live="polite" aria-atomic="true" className="space-y-1 text-sm">
    {statusKey ? <p className="font-medium">{pt(`tours.yearCalendar.meta.${statusKey}`)}</p> : null}
    {!loading
      ? reasons.map((reason) => (
          <p key={reason} className="text-muted-foreground">
            {pt(`tours.yearCalendar.meta.${reason}`)}
          </p>
        ))
      : null}
  </div>
);

const calendarStatusKey = (loading: boolean, complete: boolean, entryCount: number) =>
  loading ? 'loading' : complete ? null : entryCount ? 'partial' : 'unavailable';

const TourYearCalendarHeader = ({
  tour,
  pt,
}: {
  tour: WasteTourRecord | null;
  pt: TourYearCalendarTranslate;
}) => (
  <div className="border-b border-border-subtle bg-background px-6 py-5">
    <DialogHeader className="space-y-2">
      <DialogTitle>{pt('tours.yearCalendar.title')}</DialogTitle>
      <DialogDescription>
        {tour
          ? pt('tours.yearCalendar.description', { value: tour.name })
          : pt('tours.yearCalendar.descriptionFallback')}
      </DialogDescription>
    </DialogHeader>
  </div>
);

export const TourYearCalendarDialog = (props: TourYearCalendarDialogProps) => {
  const pt = usePluginTranslation('wasteManagement');
  const locale = resolveEditorLocale();
  const startYear = initialCalendarYear(props.tour);
  const [year, setYear] = useState(startYear);
  const canCreateShift = Boolean(
    props.canManageScheduling && props.tour && isWasteTourValidityApplicable(props.tour)
  );

  useEffect(() => {
    if (props.open) setYear(startYear);
  }, [props.open, startYear]);

  const closeOnSchedulingNavigation: MouseEventHandler<HTMLAnchorElement> = (event) => {
    if (
      !event.defaultPrevented &&
      event.button === 0 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey
    ) {
      props.onOpenChange(false);
    }
  };

  const statusId = useId();
  const loading = props.schedulingLoadState === 'loading';
  const calendar =
    props.tour && props.scheduling && !loading && props.schedulingLoadState !== 'error'
      ? calculateTourCalendarForYear(props.tour, year, props.scheduling)
      : null;
  const occurrenceEntries = calendar?.entries ?? [];
  const complete = Boolean(calendar && calendar.issues.length === 0);
  const statusKey = calendarStatusKey(loading, complete, occurrenceEntries.length);
  const reasons = props.schedulingLoadState === 'error' ? ['loadError'] : (calendar?.issues ?? []);
  const dates = occurrenceEntries.map((entry) => entry.date);
  const months = calendarMonths(occurrenceEntries, calendar, pt);

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,1500px)] max-w-none overflow-hidden p-0">
        <div className="flex max-h-[90vh] flex-col">
          <TourYearCalendarHeader tour={props.tour} pt={pt} />

          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <TourYearCalendarControls year={year} setYear={setYear} pt={pt} />
            {calendar?.cancellations?.length ? (
              <p className="text-sm text-muted-foreground">
                <span aria-hidden="true">⊘ </span>
                {pt('scheduling.tour.fields.cancelled')}
              </p>
            ) : null}

            <TourYearCalendarStatus
              id={statusId}
              statusKey={statusKey}
              loading={loading}
              reasons={reasons}
              pt={pt}
            />
            <div
              aria-describedby={statusId}
              className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3"
            >
              {months.map((month) => (
                <TourYearCalendarMonth
                  key={month.monthIndex}
                  monthIndex={month.monthIndex}
                  year={year}
                  highlightedDays={month.highlightedDays}
                  emptyMessage={month.emptyMessage}
                  tourId={props.tour?.id}
                  search={props.search}
                  canCreateShift={canCreateShift}
                  tourName={props.tour?.name}
                  locale={locale}
                  onSchedulingLinkClick={closeOnSchedulingNavigation}
                  pt={pt}
                />
              ))}
            </div>

            <TourYearCalendarDateList dates={dates} complete={complete} pt={pt} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
