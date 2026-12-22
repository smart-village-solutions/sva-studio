import React from 'react';
import {
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
} from '@sva/plugin-sdk';
import { Badge, Button } from '@sva/studio-ui-react';
import { text } from './-module-page';
import type { Stored } from './-module-fields';

/**
 * Image fields of the module pages (vouchers, decision 6; general, decision 7): file name, „Bild
 * ändern“ through the Studio media picker (library or address) and, where removable, „Festlegung
 * entfernen“.
 */

/**
 * Rights of the session for the media picker (library needs media rights, vouchers decision 6).
 * Uploading stays off: an upload is only a local draft without a public address until a content
 * save persists it, which these pages do not do.
 */
export const useMediaPermissionActions = () => {
  const { permissionActions } = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  return React.useMemo(
    () => permissionActions.filter((action) => action !== 'media.create'),
    [permissionActions]
  );
};

/** The file name of an image address, for the row (Figma: „willkommen.jpg“). */
export const fileName = (url: string) => {
  const last = url.split(/[?#]/u, 1)[0]?.split('/').filter(Boolean).pop() ?? url;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

/**
 * Image of a tile: file name, „Bild ändern“ through the Studio media picker (library or address)
 * and, where removable, „Festlegung entfernen“ (decision 6).
 */
export function ImageRow({
  label,
  help,
  warning,
  stored,
  value,
  editable,
  removable,
  error,
  difference,
  onChoose,
  onRemove,
  onRemoved,
}: {
  label: string;
  help: string;
  warning?: string;
  stored: Stored;
  value: string | undefined;
  editable: boolean;
  removable: boolean;
  error?: string;
  difference: React.ReactNode;
  onChoose: () => void;
  /** After „Festlegung entfernen“ the button goes away; focus moves to the choose button (WCAG 2.4.3). */
  onRemoved?: (choose: HTMLButtonElement | null) => void;
  onRemove: () => void;
}) {
  const chooseRef = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const unsupported = stored?.state === 'unsupported';
  const notes = { help: unsupported ? text('unsupportedHelp') : help, warning, error };
  // The button names the current image too, so a screen reader says which one is set.
  const described = [
    `${id}-file`,
    ...(Object.keys(notes) as (keyof typeof notes)[])
      .filter((key) => notes[key])
      .map((key) => `${id}-${key}`),
  ].join(' ');
  return (
    <div className="space-y-1" role="group" aria-labelledby={`${id}-label`}>
      <div className="flex flex-wrap items-center gap-2">
        <p id={`${id}-label`} className="text-sm font-medium">
          {label}
        </p>
        {unsupported && <Badge variant="secondary">{text('unsupported')}</Badge>}
      </div>
      <p id={`${id}-file`} className="break-all text-sm text-muted-foreground" title={value}>
        {value ? fileName(value) : text('common.image.none')}
      </p>
      {notes.help && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {notes.help}
        </p>
      )}
      {warning && (
        <p id={`${id}-warning`} className="text-xs text-status-warning-foreground">
          {warning}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
      {editable && !unsupported && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            ref={chooseRef}
            type="button"
            variant="secondary"
            className="w-[176px]"
            aria-describedby={described}
            aria-invalid={error ? true : undefined}
            onClick={onChoose}
          >
            {text(value ? 'common.image.change' : 'common.image.choose')}
          </Button>
          {removable && value !== undefined && (
            <Button
              type="button"
              variant="tertiary"
              onClick={() => {
                onRemove();
                onRemoved?.(chooseRef.current);
              }}
            >
              {text('common.removeSetting')}
            </Button>
          )}
        </div>
      )}
      {difference}
    </div>
  );
}

