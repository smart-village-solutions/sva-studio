import { formatCalendarDate, usePluginTranslation } from '@sva/plugin-sdk';
import { useId, type MouseEventHandler } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sva/studio-ui-react';

import type { WasteManagementSearchParams } from './search-params.js';
import {
  WasteTourCancellationEditLink,
  WasteTourShiftCreateLink,
} from './waste-management.tour-shift-create-link.js';

export type CalendarOccurrence = Readonly<{
  shifted: boolean;
  originalDate: string | null;
  origins?: readonly string[];
  cancellationId?: string;
  cancelledOnly?: boolean;
}>;

const resolveCalendarDayClassName = (active: boolean, shifted: boolean): string => {
  if (!active) return 'border-transparent bg-transparent text-foreground';
  return shifted
    ? 'border-input bg-card font-semibold text-foreground'
    : 'border-primary bg-primary font-semibold text-primary-foreground';
};

export type CalendarDayProps = {
  readonly layout?: 'grid' | 'list';
  readonly day: number;
  readonly monthIndex: number;
  readonly year: number;
  readonly occurrence?: CalendarOccurrence;
  readonly tourId?: string;
  readonly search?: WasteManagementSearchParams;
  readonly canCreateShift: boolean;
  readonly tourName?: string;
  readonly locale: string;
  readonly onSchedulingLinkClick: MouseEventHandler<HTMLAnchorElement>;
  readonly pt: ReturnType<typeof usePluginTranslation>;
};

const calendarOccurrenceOrigins = (occurrence: CalendarOccurrence, date: string) =>
  occurrence.cancelledOnly
    ? []
    : (occurrence.origins ?? [occurrence.originalDate ?? date]);

const CalendarShiftLink = ({
  occurrence,
  canCreateShift,
  search,
  tourId,
  originalDate,
  tourName,
  locale,
  onSchedulingLinkClick,
  pt,
}: Pick<
  CalendarDayProps,
  | 'occurrence'
  | 'canCreateShift'
  | 'search'
  | 'tourId'
  | 'tourName'
  | 'locale'
  | 'onSchedulingLinkClick'
  | 'pt'
> &
  Readonly<{ originalDate: string }>) => {
  if (!occurrence || !canCreateShift || !search || !tourId) return null;

  const format = (date: string) => formatCalendarDate(date, locale) ?? date;
  const overlayClass =
    'absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
  const origins = calendarOccurrenceOrigins(occurrence, originalDate);
  const pickerLabel = pt('tours.yearCalendar.actions.chooseOccurrence', {
    date: format(originalDate),
  });
  const cancellationLink = (overlay: boolean) => (
    <WasteTourCancellationEditLink
      id={occurrence.cancellationId}
      search={search}
      tourName={tourName}
      date={format(originalDate)}
      overlayClass={overlay ? overlayClass : undefined}
      onClick={onSchedulingLinkClick}
      pt={pt}
    />
  );
  const changeLink = (origin: string, overlay: boolean) => (
    <WasteTourShiftCreateLink
      key={origin}
      search={search}
      tourId={tourId}
      originalDate={origin}
      effectiveDate={originalDate}
      label={pt('tours.yearCalendar.actions.changeOccurrence', {
        date: format(origin),
        name: tourName ?? '',
      })}
      unstyled={overlay}
      onClick={onSchedulingLinkClick}
      className={overlay ? overlayClass : 'justify-start whitespace-normal'}
    >
      <span className={overlay ? 'sr-only' : undefined}>
        {pt('tours.yearCalendar.meta.originalOccurrence', { date: format(origin) })}
      </span>
    </WasteTourShiftCreateLink>
  );
  if (origins.length === 0) return cancellationLink(true);
  if (origins.length === 1 && !occurrence.cancellationId) return changeLink(origins[0], true);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className={`${overlayClass} h-full w-full`}
          aria-label={pickerLabel}
        />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{pickerLabel}</DialogTitle>
          <DialogDescription>{pt('tours.yearCalendar.meta.chooseOrigin')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {origins.map((origin) => changeLink(origin, false))}
          {cancellationLink(false)}
        </div>
      </DialogContent>
    </Dialog>
  );
};

const CalendarCancellationLabel = ({ layout, pt }: Pick<CalendarDayProps, 'layout' | 'pt'>) =>
  layout === 'grid' ? (
    <>
      <span aria-hidden="true" className="ml-1">
        ⊘
      </span>
      <span className="sr-only">{pt('scheduling.tour.fields.cancelled')}</span>
    </>
  ) : (
    <span className="text-xs">{pt('scheduling.tour.fields.cancelled')}</span>
  );

const CalendarShiftLabel = ({
  layout,
  label,
  id,
}: Pick<CalendarDayProps, 'layout'> & { label: string; id: string }) => (
  <>
    <span id={id} className={layout === 'list' ? 'text-xs text-muted-foreground' : 'sr-only'}>
      {label}
    </span>
    {layout === 'grid' ? (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-border-subtle bg-popover px-2 py-1 text-xs font-medium text-popover-foreground shadow-md group-hover:block group-focus:block"
      >
        {label}
      </span>
    ) : null}
  </>
);

export const TourYearCalendarDay = ({
  day,
  monthIndex,
  year,
  occurrence,
  tourId,
  search,
  canCreateShift,
  tourName,
  locale,
  onSchedulingLinkClick,
  pt,
  layout = 'grid',
}: CalendarDayProps) => {
  const descriptionId = useId();
  const shifted = occurrence?.shifted ?? false;
  const active = occurrence !== undefined;
  const cancelled = Boolean(occurrence?.cancellationId);
  const originalDate = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const shiftedLabel =
    shifted && occurrence?.originalDate
      ? pt('tours.yearCalendar.meta.shiftedReplacementFor', {
          value: formatCalendarDate(occurrence.originalDate, locale) ?? occurrence.originalDate,
        })
      : null;
  const shiftedDescriptionId = shiftedLabel ? descriptionId : undefined;
  return (
    <div
      role={shiftedLabel ? 'group' : undefined}
      aria-label={shiftedLabel ? formatCalendarDate(originalDate, locale) : undefined}
      aria-describedby={shiftedDescriptionId}
      data-shifted={active ? String(shifted) : undefined}
      tabIndex={shiftedLabel ? 0 : undefined}
      className={`group relative flex min-h-11 items-center ${layout === 'list' ? 'flex-col justify-center gap-1 px-3 py-2' : 'min-w-11 justify-center p-1'} rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${resolveCalendarDayClassName(active && !occurrence?.cancelledOnly, shifted)}`}
    >
      {layout === 'list' ? formatCalendarDate(originalDate, locale) : day}
      {cancelled && <CalendarCancellationLabel layout={layout} pt={pt} />}
      <CalendarShiftLink
        occurrence={occurrence}
        canCreateShift={canCreateShift}
        search={search}
        tourId={tourId}
        originalDate={originalDate}
        tourName={tourName}
        locale={locale}
        onSchedulingLinkClick={onSchedulingLinkClick}
        pt={pt}
      />
      {shiftedLabel && (
        <CalendarShiftLabel label={shiftedLabel} id={descriptionId} layout={layout} />
      )}
    </div>
  );
};
