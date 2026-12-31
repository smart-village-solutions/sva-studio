import React from 'react';
import { Badge, Button, Select, StudioNotice } from '@sva/studio-ui-react';
import { serviceTiles } from '@sva/sva-mainserver/app-configuration';
import { text } from './-module-page';
import { effectHelp, FormCard, SwitchRow, ValueRow, type Effect, type HelpLine } from './-module-fields';
import {
  draftValue,
  errorKey,
  keyLabel,
  orderLabel,
  tileLabel,
  type Draft,
  type Errors,
  type ServiceTileKey,
  type Tile,
} from './-vouchers-draft';

const { orders: genericItemOrders, orderChoices: voucherOrderChoices } = serviceTiles;

/** What a tile panel gets from the form. */
export type TilePanelProps = {
  tile: Tile;
  /** Number of tiles in the file, for „Kachel n von m“. */
  total: number;
  draft: Draft;
  errors: Errors;
  effect: Effect;
  /** Right and unlocked variant; read-only keys stay visible and greyed (decision 1). */
  editable: boolean;
  differ: (key: ServiceTileKey) => React.ReactNode;
  edit: (key: ServiceTileKey, value: string | boolean | undefined) => void;
  revert: (key: ServiceTileKey) => void;
  chooseImage: (key: 'tile' | 'headerImage') => void;
};

const minAppVersion = '4.0.0';

/** Names of app screens a tile may open instead of the voucher list; others show as stored. */
const routeLabels: Partial<Record<string, string>> = { Map: 'vouchers.otherTarget.routes.Map' };
const targetName = (routeName: string | null) => {
  const key = routeName ? routeLabels[routeName] : undefined;
  return key ? text(key) : (routeName ?? '');
};

/** The card of one tile (frames 01 and 02): all keys, or only the hint for another target. */
export function VoucherTilePanel(props: TilePanelProps) {
  const { tile, total } = props;
  const position = text('vouchers.position', { n: tile.origin + 1, total });
  return (
    <FormCard
      title={tileLabel(tile)}
      description={tile.editable ? `${position} ${text('vouchers.opensList')}` : position}
    >
      {tile.editable ? (
        <TileFields {...props} />
      ) : (
        <StudioNotice tone="info" title={text('vouchers.otherTarget.title')}>
          {text('vouchers.otherTarget.text', { target: targetName(tile.target.routeName) })}
        </StudioNotice>
      )}
    </FormCard>
  );
}

function TileFields({ tile, draft, errors, effect, editable, differ, edit, revert, chooseImage }: TilePanelProps) {
  const value = (key: ServiceTileKey) => draftValue(draft, tile, key);
  const keyEditable = (key: ServiceTileKey) => editable && tile[key].state !== 'unsupported';
  // App defaults are `appDefault` lines: shown only where the setting fully takes effect (contract 7).
  const help = (lines: readonly HelpLine[]) => effectHelp(effect, minAppVersion, lines);
  const error = (key: ServiceTileKey) => errors[errorKey(tile.origin, key)];
  const showFilter = value('showFilter');
  const loadedFilter = tile.showFilter.state === 'value' ? tile.showFilter.value : true;
  return (
    <div className="space-y-5">
      <ImageRow
        label={keyLabel('tile')}
        help={help([])}
        warning={tile.hasIcon ? text('vouchers.fields.tile.icon') : undefined}
        stored={tile.tile}
        value={value('tile') as string | undefined}
        editable={keyEditable('tile')}
        removable={false}
        error={error('tile')}
        difference={differ('tile')}
        onChoose={() => chooseImage('tile')}
        onRemove={() => edit('tile', undefined)}
      />
      <ValueRow
        label={keyLabel('accessibilityLabel')}
        help={help([text('vouchers.fields.accessibilityLabel.help')])}
        // Always shown, worded as a condition: `personalizedTiles` is in globalSettings (Carsten, #2580).
        warning={text('vouchers.fields.accessibilityLabel.personalization')}
        input="text"
        stored={tile.accessibilityLabel}
        value={value('accessibilityLabel') as string | undefined}
        editable={keyEditable('accessibilityLabel')}
        removable={false}
        error={error('accessibilityLabel')}
        difference={differ('accessibilityLabel')}
        onChange={(next) => edit('accessibilityLabel', next)}
      />
      <ValueRow
        label={keyLabel('title')}
        help={help([text('vouchers.fields.title.help')])}
        input="text"
        stored={tile.title}
        value={value('title') as string | undefined}
        editable={keyEditable('title')}
        // Emptying the field removes the title; there is no separate reset (frame 01).
        removable={false}
        error={error('title')}
        difference={differ('title')}
        onChange={(next) => edit('title', next)}
      />
      <ImageRow
        label={keyLabel('headerImage')}
        help={help([])}
        stored={tile.headerImage}
        value={value('headerImage') as string | undefined}
        editable={keyEditable('headerImage')}
        removable
        error={error('headerImage')}
        difference={differ('headerImage')}
        onChoose={() => chooseImage('headerImage')}
        onRemove={() => edit('headerImage', undefined)}
        onRemoved={(choose) => choose?.focus()}
      />
      <SwitchRow
        label={keyLabel('showFilter')}
        help={help([
          // Without a value only what the app does (frame 01), like the places switches.
          tile.showFilter.state !== 'value' && typeof showFilter !== 'boolean'
            ? { appDefault: text('vouchers.fields.showFilter.missing') }
            : text('vouchers.fields.showFilter.help'),
          ...(tile.categoryId === null ? [] : [text('vouchers.fields.showFilter.fixedCategory')]),
        ])}
        value={typeof showFilter === 'boolean' ? showFilter : undefined}
        fallback={loadedFilter}
        stored={tile.showFilter}
        editable={keyEditable('showFilter')}
        difference={differ('showFilter')}
        // Back in its loaded position, the switch writes nothing (places, decision 2).
        onChange={(next) => (next === loadedFilter ? revert('showFilter') : edit('showFilter', next))}
      />
      <ValueRow
        label={keyLabel('limit')}
        help={help([text('vouchers.fields.limit.help')])}
        unit={text('vouchers.fields.limit.unit')}
        input="number"
        stored={tile.limit}
        value={value('limit') as string | undefined}
        editable={keyEditable('limit')}
        removable
        error={error('limit')}
        difference={differ('limit')}
        onChange={(next) => edit('limit', next)}
      />
      <OrderRow
        tile={tile}
        value={value('order') as string | null | undefined}
        help={help}
        error={error('order')}
        editable={keyEditable('order')}
        difference={differ('order')}
        onChange={(next) => edit('order', next)}
      />
      <MoreDetails tile={tile} />
    </div>
  );
}

/** The file name of an image address, for the row (Figma: „willkommen.jpg“). */
const fileName = (url: string) => {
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
function ImageRow({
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
  stored: Tile['tile'];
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
  const unsupported = stored.state === 'unsupported';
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
        {value ? fileName(value) : text('vouchers.image.none')}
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
            {text(value ? 'vouchers.image.change' : 'vouchers.image.choose')}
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

/**
 * Sort order (decision 7): five choices; another `GenericItemOrder` shows as „Eigene Sortierung“ and
 * stays; `null` is its own state until a choice or the removal (design table).
 */
function OrderRow({
  tile,
  value,
  help,
  error,
  editable,
  difference,
  onChange,
}: {
  tile: Tile;
  value: string | null | undefined;
  help: (lines: readonly HelpLine[]) => string;
  error?: string;
  editable: boolean;
  difference: React.ReactNode;
  onChange: (value: string | undefined) => void;
}) {
  const id = React.useId();
  const unsupported = tile.order.state === 'unsupported';
  // A custom stock order stays offered after another choice, so it can be picked again (review).
  const isCustom = (order: unknown): order is string =>
    typeof order === 'string' &&
    (genericItemOrders as readonly string[]).includes(order) &&
    !(voucherOrderChoices as readonly string[]).includes(order);
  const stock = tile.order.state === 'value' ? tile.order.value : undefined;
  const custom = isCustom(value) ? value : isCustom(stock) ? stock : undefined;
  const note = unsupported
    ? text('unsupportedHelp')
    : help([
        ...(value === null ? [text('vouchers.fields.order.null')] : []),
        { appDefault: text('vouchers.fields.order.missing') },
      ]);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-select`} className="text-sm font-medium">
          {keyLabel('order')}
        </label>
        {unsupported && <Badge variant="secondary">{text('unsupported')}</Badge>}
      </div>
      <Select
        id={`${id}-select`}
        value={typeof value === 'string' ? value : ''}
        disabled={!editable}
        aria-invalid={error ? true : undefined}
        aria-describedby={[...(note ? [`${id}-help`] : []), ...(error ? [`${id}-error`] : [])].join(' ') || undefined}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        {typeof value !== 'string' && <option value="">{text('vouchers.fields.order.choose')}</option>}
        {custom && <option value={custom}>{orderLabel(custom)}</option>}
        {voucherOrderChoices.map((order) => (
          <option key={order} value={order}>
            {orderLabel(order)}
          </option>
        ))}
      </Select>
      {note && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {note}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
      {editable && value !== undefined && (
        <Button
          type="button"
          variant="tertiary"
          onClick={() => {
            onChange(undefined);
            document.getElementById(`${id}-select`)?.focus();
          }}
        >
          {text('common.removeSetting')}
        </Button>
      )}
      {difference}
    </div>
  );
}

/** Read-only details kept on saving (Figma „Weitere Angaben“; decisions 3 and 10). */
function MoreDetails({ tile }: { tile: Tile }) {
  const parts = [
    text('vouchers.more.opens', { target: text('vouchers.more.voucherList') }),
    ...(tile.categoryId === null
      ? []
      : [text('vouchers.more.fixedCategory', { id: String(tile.categoryId) })]),
    ...(tile.categoryCount > 0
      ? [text('vouchers.more.categories', { count: tile.categoryCount })]
      : []),
  ];
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{text('vouchers.more.label')}</p>
      <p className="text-sm text-muted-foreground">
        {`${parts.join(' · ')}. ${text('vouchers.more.kept')}`}
      </p>
    </div>
  );
}
