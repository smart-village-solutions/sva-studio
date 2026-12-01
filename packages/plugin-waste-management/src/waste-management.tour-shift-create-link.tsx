import { Link } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { buttonVariants, cn, type ButtonProps } from '@sva/studio-ui-react';
import type { MouseEventHandler, ReactNode } from 'react';

import type { WasteManagementSearchParams } from './search-params.js';
import {
  clearTourShiftCreateContext,
  toCreateTourShiftSearch,
} from './waste-management.tour-shift-navigation.js';

const closeBeforeNavigation =
  (close?: () => void): MouseEventHandler<HTMLAnchorElement> =>
  (event) => {
    if (
      !event.defaultPrevented &&
      event.button === 0 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey
    ) {
      close?.();
    }
  };

export const WasteTourShiftCreateLink = ({
  search,
  tourId,
  originalDate,
  effectiveDate,
  label,
  accessibleLabel = label,
  variant = 'secondary',
  size = 'sm',
  className,
  children,
  unstyled = false,
  disabled = false,
  disabledDescription,
  onNavigate,
}: {
  readonly search: WasteManagementSearchParams;
  readonly tourId: string;
  readonly originalDate?: string;
  readonly effectiveDate?: string;
  readonly label: string;
  readonly accessibleLabel?: string;
  readonly variant?: ButtonProps['variant'];
  readonly size?: ButtonProps['size'];
  readonly className?: string;
  readonly children?: ReactNode;
  readonly unstyled?: boolean;
  readonly disabled?: boolean;
  readonly disabledDescription?: string;
  readonly onNavigate?: () => void;
}) => {
  const content = (
    <>
      {children ?? <span>{label}</span>}
      {disabledDescription ? <span className="sr-only"> {disabledDescription}</span> : null}
    </>
  );
  const linkClassName = unstyled ? className : cn(buttonVariants({ variant, size }), className);

  if (disabled) {
    return (
      <span
        aria-disabled="true"
        aria-label={`${accessibleLabel}. ${disabledDescription ?? ''}`.trim()}
        className={cn(linkClassName, 'cursor-not-allowed opacity-60')}
      >
        {content}
      </span>
    );
  }

  return (
    <Link
      to="/plugins/waste-management"
      search={toCreateTourShiftSearch(search, { tourId, originalDate, effectiveDate })}
      aria-label={accessibleLabel}
      onClick={closeBeforeNavigation(onNavigate)}
      className={linkClassName}
    >
      {content}
    </Link>
  );
};

export const WasteTourCancellationEditLink = ({
  id,
  search,
  tourName,
  date,
  overlayClass,
  onNavigate,
  pt,
}: {
  id?: string;
  search: WasteManagementSearchParams;
  tourName?: string;
  date: string;
  overlayClass?: string;
  onNavigate?: () => void;
  pt: ReturnType<typeof usePluginTranslation>;
}) => {
  if (!id) return null;
  const label = pt('tours.yearCalendar.actions.editCancellation', { name: tourName ?? '', date });
  return (
    <Link
      to="/plugins/waste-management"
      search={{
        ...clearTourShiftCreateContext(search),
        tab: 'scheduling',
        schedulingView: 'edit',
        schedulingEntryType: 'tour-shift',
        schedulingEntryId: id,
      }}
      onClick={closeBeforeNavigation(onNavigate)}
      className={overlayClass ?? 'text-sm font-medium text-link underline'}
    >
      <span className={overlayClass ? 'sr-only' : undefined}>{label}</span>
    </Link>
  );
};
