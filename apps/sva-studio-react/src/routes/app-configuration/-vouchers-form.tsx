import React from 'react';
import {
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  ContentMediaPickerOverlay,
  StudioDetailTabs,
  StudioInsetPanel,
  useContentMediaPicker,
} from '@sva/studio-ui-react';
import type { AppConfigurationFields } from '@sva/sva-mainserver';
import { VariantDifference, text } from './-module-page';
import { FormCard } from './-module-fields';
import { ModuleFormFrame, useModuleSave } from './-module-form';
import { SaveBar } from './-module-save';
import { moduleFieldEffect, type ModuleFormProps } from './-module-page-shell';
import {
  conflictRows,
  draftErrors,
  keyDisplay,
  sameAsLoaded,
  keyLabel,
  tabId,
  tileLabel,
  tilesOf,
  vouchersModule,
  type ServiceTileKey,
  type Tile,
} from './-vouchers-draft';
import { VoucherTilePanel } from './-vouchers-tile';

/** Form of the voucher page: a list without tiles (frame 03), or one tab per tile (decisions 1 and 2). */
export function VouchersForm(props: ModuleFormProps) {
  if (tilesOf(props.document.fields).length > 0) return <TileTabs {...props} />;
  return (
    <div className="space-y-6">
      <StudioInsetPanel>
        <FormCard title={text('vouchers.empty.title')} description={text('vouchers.empty.description')}>
          <p role="status" className="text-base text-muted-foreground">
            {text('vouchers.empty.text')}
          </p>
        </FormCard>
      </StudioInsetPanel>
      {props.canWrite && <SaveBar status={text('common.allSaved')} />}
    </div>
  );
}

type ImageTarget = { origin: number; key: 'tile' | 'headerImage' };

/**
 * Rights of the session for the media picker (library needs media rights, decision 6). Uploading
 * stays off: an upload is only a local draft without a public address until a content save
 * persists it, which this page does not do.
 */
const usePermissionActions = () => {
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

/**
 * The same tile in another variant: the one tile with its identity (decision 3). With a doubled
 * identity there or here, no tile is matched, so no wrong value is compared.
 */
const sameTile = (fields: AppConfigurationFields, tile: Tile) => {
  const matches = tilesOf(fields).filter((other) => other.identity === tile.identity);
  return matches.length === 1 ? matches[0] : undefined;
};

function TileTabs({ document, version, canWrite, others, reportDirty, onSaved }: ModuleFormProps) {
  const tiles = tilesOf(document.fields);
  const [tab, setTab] = React.useState(tabId(tiles[0]?.origin ?? 0));
  const state = useModuleSave({ document, version, module: vouchersModule, onSaved, onTab: setTab });
  const { fields, draft, changes } = state;
  const editable = canWrite && version.editable;
  const effect = moduleFieldEffect(version.selected, 'voucherTiles');
  const errors = draftErrors(draft, fields, state.serverErrors, state.reviewed);

  const revert = (origin: number, key: ServiceTileKey) => {
    const rest = { ...draft[origin] };
    delete rest[key];
    state.change({ [origin]: rest });
  };
  // A value typed back to the loaded one leaves the draft: no change, no check, not unsaved.
  const edit = (origin: number, key: ServiceTileKey, value: string | boolean | undefined) => {
    const tile = tilesOf(fields).find((candidate) => candidate.origin === origin);
    if (tile && sameAsLoaded(tile, key, value)) revert(origin, key);
    else state.change({ [origin]: { ...draft[origin], [key]: value } });
  };

  // One picker for the page; it fills the image row that opened it (library or address).
  const target = React.useRef<ImageTarget>(undefined);
  const media = useContentMediaPicker({
    canEditContent: editable,
    imagesOnly: true,
    permissionActions: usePermissionActions(),
    onSelect: (asset) => {
      if (target.current && asset.persistentUrl)
        edit(target.current.origin, target.current.key, asset.persistentUrl);
    },
  });
  const translate = usePluginTranslation('vouchers');

  const loaded = tilesOf(fields);
  const tabs = loaded.map((tile) => {
    const unique = loaded.filter((other) => other.identity === tile.identity).length === 1;
    // Variants where this tile can be told apart; the selected one compares the tile itself.
    const comparable = unique ? others.filter((other) => sameTile(other.fields, tile)) : [];
    const prefix = `${tile.origin}.`;
    const error = Object.keys(errors).some((key) => key.startsWith(prefix));
    const changed = !!changes.voucherTiles?.tiles.some((edit) => edit.origin === tile.origin);
    return {
      id: tabId(tile.origin),
      label: tileLabel(tile),
      title: null,
      hasChanges: error || changed,
      changeLabel: text(error ? 'common.tabError' : 'common.tabChanged'),
      panel: (
        <VoucherTilePanel
          tile={tile}
          total={loaded.length}
          draft={draft}
          errors={errors}
          effect={effect}
          editable={editable && effect !== 'none'}
          differ={(key) => (
            <VariantDifference
              field="voucherTiles"
              label={`${tileLabel(tile)}: ${keyLabel(key)}`}
              selected={version.selected}
              current={fields}
              others={comparable}
              pick={(variant) => (variant === fields ? tile : sameTile(variant, tile))?.[key] as never}
              display={(value) => keyDisplay(key, value as Tile[ServiceTileKey] | undefined)}
            />
          )}
          edit={(key, value) => edit(tile.origin, key, value)}
          revert={(key) => revert(tile.origin, key)}
          chooseImage={(key) => {
            target.current = { origin: tile.origin, key };
            media.picker.openLibrary();
          }}
        />
      ),
    };
  });

  return (
    <ModuleFormFrame
      state={state}
      version={version}
      canWrite={canWrite}
      conflictTitle={text('vouchers.conflictTitle')}
      conflictRows={conflictRows(state.review, fields, changes)}
      invalid={Object.keys(errors).some((key) => errors[key])}
      reportDirty={reportDirty}
    >
      {(lock) => (
        <>
          <StudioDetailTabs
            ariaLabel={text('vouchers.tiles')}
            mobileSelectLabel={text('vouchers.tiles')}
            value={tab}
            onValueChange={setTab}
            keepMounted="all"
            tabs={tabs.map((entry) => ({ ...entry, panel: lock(entry.panel) }))}
          />
          <ContentMediaPickerOverlay
            media={media}
            translate={translate}
            onAddManual={(url) => {
              if (target.current && url) edit(target.current.origin, target.current.key, url);
              media.picker.close();
              return '';
            }}
          />
        </>
      )}
    </ModuleFormFrame>
  );
}

