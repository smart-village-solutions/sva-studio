import React from 'react';
import { Badge, Button, Select, StudioNotice } from '@sva/studio-ui-react';
import { serviceTiles } from '@sva/sva-mainserver/app-configuration';
import { text } from './-module-page';
import { effectHelp, FormCard, SwitchRow, ValueRow, type Effect } from './-module-fields';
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

/** The card of one tile (Figma frames 01 and 02): all keys, or only the hint for another target. */
export function VoucherTilePanel(props: TilePanelProps) {
  const { tile } = props;
  return (
    <FormCard title={tileLabel(tile)} description={text('vouchers.cardDescription')}>
      {tile.editable ? (
        <TileFields {...props} />
      ) : (
        <StudioNotice tone="info" title={text('vouchers.otherTarget.title')}>
          {text('vouchers.otherTarget.text')}
        </StudioNotice>
      )}
    </FormCard>
  );
}

function TileFields({ tile, draft, errors, effect, editable, differ, edit, revert, chooseImage }: TilePanelProps) {
  const value = (key: ServiceTileKey) => draftValue(draft, tile, key);
  const keyEditable = (key: ServiceTileKey) => editable && tile[key].state !== 'unsupported';
  const help = (lines: string[]) => effectHelp(effect, minAppVersion, lines);
  const error = (key: ServiceTileKey) => errors[errorKey(tile.origin, key)];
  const showFilter = value('showFilter');
  const loadedFilter = tile.showFilter.state === 'value' ? tile.showFilter.value : true;
  return (
    <div className="space-y-5">
      <ImageRow
        label={keyLabel('tile')}
        help={help([text('vouchers.fields.tile.help')])}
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
        warning={tile.hasTopTitle ? undefined : text('vouchers.fields.accessibilityLabel.personalization')}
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
        help={help([
          text('vouchers.fields.title.help'),
          ...(value('title') === undefined ? [text('vouchers.fields.title.missing')] : []),
        ])}
        input="text"
        stored={tile.title}
        value={value('title') as string | undefined}
        editable={keyEditable('title')}
        removable
        error={error('title')}
        difference={differ('title')}
        onChange={(next) => edit('title', next)}
      />
      <ImageRow
        label={keyLabel('headerImage')}
        help={help([text('vouchers.fields.headerImage.help')])}
        stored={tile.headerImage}
        value={value('headerImage') as string | undefined}
        editable={keyEditable('headerImage')}
        removable
        error={error('headerImage')}
        difference={differ('headerImage')}
        onChoose={() => chooseImage('headerImage')}
        onRemove={() => edit('headerImage', undefined)}
      />
      <SwitchRow
        label={keyLabel('showFilter')}
        help={help([
          text('vouchers.fields.showFilter.help'),
          ...(tile.showFilter.state === 'value' ? [] : [text('vouchers.fields.showFilter.missing')]),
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
        help={help([
          text('vouchers.fields.limit.help'),
          ...(value('limit') === undefined ? [text('vouchers.fields.limit.missing')] : []),
        ])}
        placeholder={text('vouchers.fields.limit.placeholder')}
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
  onRemove: () => void;
}) {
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
      <p id={`${id}-file`} className="break-all text-sm text-foreground" title={value}>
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
            type="button"
            variant="secondary"
            aria-describedby={described}
            aria-invalid={error ? true : undefined}
            onClick={onChoose}
          >
            {text(value ? 'vouchers.image.change' : 'vouchers.image.choose')}
          </Button>
          {removable && value !== undefined && (
            <Button type="button" variant="tertiary" onClick={onRemove}>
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
  help: (lines: string[]) => string;
  error?: string;
  editable: boolean;
  difference: React.ReactNode;
  onChange: (value: string | undefined) => void;
}) {
  const id = React.useId();
  const unsupported = tile.order.state === 'unsupported';
  const custom =
    typeof value === 'string' &&
    (genericItemOrders as readonly string[]).includes(value) &&
    !(voucherOrderChoices as readonly string[]).includes(value);
  const note = unsupported
    ? text('unsupportedHelp')
    : help(value === null ? [text('vouchers.fields.order.null')] : value === undefined ? [text('vouchers.fields.order.missing')] : []);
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
        {custom && <option value={value}>{orderLabel(value)}</option>}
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
      <p className="text-xs text-muted-foreground">
        {`${parts.join(' · ')}. ${text('vouchers.more.kept')}`}
      </p>
    </div>
  );
}
