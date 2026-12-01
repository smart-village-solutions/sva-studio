import {
  TourYearCalendarDay,
  type CalendarDayProps,
  type CalendarOccurrence,
} from './waste-management.tours-year-calendar-day.js';

export const TourYearCalendarMonth = ({
  monthIndex,
  year,
  highlightedDays,
  emptyMessage,
  tourId,
  search,
  canCreateShift,
  tourName,
  locale,
  onSchedulingLinkClick,
  pt,
}: Omit<CalendarDayProps, 'day' | 'occurrence' | 'layout'> &
  Readonly<{
    highlightedDays: ReadonlyMap<number, CalendarOccurrence>;
    emptyMessage: string | undefined;
  }>) => {
  const dayProps = {
    monthIndex,
    year,
    tourId,
    search,
    canCreateShift,
    tourName,
    locale,
    onSchedulingLinkClick,
    pt,
  };
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const startWeekday = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    first
  );
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2026, 0, 5 + index))
    )
  );

  return (
    <section className="space-y-3 rounded-lg border border-border-subtle bg-surface-inset p-4">
      <h3 className="text-sm font-semibold capitalize tracking-wide">{monthLabel}</h3>
      <div className="hidden sm:block" data-year-calendar-layout="grid">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          {weekdayLabels.map((day) => (
            <div key={`${monthIndex}-${day}`}>{day}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm">
          {Array.from({ length: startWeekday }).map((_, index) => (
            <div key={`empty-${monthIndex}-${index}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => index + 1).map((day) => (
            <TourYearCalendarDay
              key={`${monthIndex}-${day}`}
              day={day}
              {...dayProps}
              occurrence={highlightedDays.get(day)}
            />
          ))}
        </div>
      </div>
      <ul className="space-y-2 sm:hidden" data-year-calendar-layout="list">
        {highlightedDays.size
          ? Array.from(highlightedDays.entries())
              .sort(([left], [right]) => left - right)
              .map(([day, occurrence]) => (
                <li key={day}>
                  <TourYearCalendarDay
                    day={day}
                    {...dayProps}
                    occurrence={occurrence}
                    layout="list"
                  />
                </li>
              ))
          : null}
      </ul>
      {!highlightedDays.size && emptyMessage ? (
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      ) : null}
    </section>
  );
};
