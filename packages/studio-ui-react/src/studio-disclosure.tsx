import { IconChevronDown } from '@tabler/icons-react';
import * as React from 'react';

import { badgeVariants } from './badge.js';
import { cn } from './utils.js';

export type StudioDisclosureProps = Readonly<{
  title: React.ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Short state beside the title, for example an error inside the closed content. */
  badge?: React.ReactNode;
  /** The header button, so the page can move the focus to it. */
  headerRef?: React.Ref<HTMLButtonElement>;
  children?: React.ReactNode;
  className?: string;
}>;

/** A row that opens and closes its content (Figma `Disclosure`); the page decides which one is open. */
export function StudioDisclosure({
  title,
  open,
  onOpenChange,
  badge,
  headerRef,
  children,
  className,
}: StudioDisclosureProps) {
  const id = React.useId();
  return (
    <div className={cn('rounded-lg border border-border-subtle bg-card', className)}>
      <h3>
        <button
          ref={headerRef}
          id={`${id}-header`}
          type="button"
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-expanded={open}
          aria-controls={open ? `${id}-content` : undefined}
          onClick={() => onOpenChange(!open)}
        >
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 break-words">{title}</span>
            {badge ? <span className={badgeVariants({ variant: 'destructive' })}>{badge}</span> : null}
          </span>
          <IconChevronDown
            aria-hidden="true"
            className={cn('h-4 w-4 shrink-0 text-muted-foreground', open && 'rotate-180')}
          />
        </button>
      </h3>
      {open ? (
        <div
          id={`${id}-content`}
          role="region"
          aria-labelledby={`${id}-header`}
          className="space-y-4 p-4 pt-6"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
