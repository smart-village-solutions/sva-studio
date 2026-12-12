import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
} from '@tabler/icons-react';
import * as React from 'react';

import { cn } from './utils.js';

export type StudioNoticeTone = 'success' | 'info' | 'warning' | 'error';

const toneClasses: Record<StudioNoticeTone, string> = {
  success: 'border-status-success-foreground bg-status-success text-status-success-foreground',
  info: 'border-status-info-foreground bg-status-info text-status-info-foreground',
  warning: 'border-status-warning-foreground bg-status-warning text-status-warning-foreground',
  error: 'border-status-error-foreground bg-status-error text-status-error-foreground',
};

const toneIcons = {
  success: IconCircleCheck,
  info: IconInfoCircle,
  warning: IconAlertTriangle,
  error: IconAlertCircle,
} as const satisfies Record<StudioNoticeTone, typeof IconInfoCircle>;

export type StudioNoticeProps = Readonly<{
  tone: StudioNoticeTone;
  title: React.ReactNode;
  children?: React.ReactNode;
  /** Buttons inside the notice, below its text (Figma „Alert mit Aktionen“). */
  actions?: React.ReactNode;
  role?: 'alert' | 'status';
  className?: string;
}>;

/** A notice with icon, title, description and optional actions inside the box. */
export function StudioNotice({ tone, title, children, actions, role, className }: StudioNoticeProps) {
  const Icon = toneIcons[tone];
  return (
    <div
      role={role}
      className={cn('flex w-full gap-3 rounded-lg border p-4 text-sm', toneClasses[tone], className)}
    >
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold">{title}</p>
        {children ? <div>{children}</div> : null}
        {actions ? <div className="flex flex-wrap items-center gap-2 pt-2">{actions}</div> : null}
      </div>
    </div>
  );
}
