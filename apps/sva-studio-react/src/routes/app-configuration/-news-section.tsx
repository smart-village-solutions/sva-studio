import React from 'react';
import {
  Button,
  SearchableMultiSelect,
  SearchableSelect,
  StudioDisclosure,
} from '@sva/studio-ui-react';
import { minAppVersionEffect, newsSections } from '@sva/sva-mainserver/app-configuration';
import type { AppVersionRange, NewsSectionKey, NewsSectionProjection } from '@sva/sva-mainserver';
import { text } from './-module-page';
import { effectHelp, ValueRow } from './-module-fields';
import { typedCategoryId, typedCategoryIds, type NewsCategories } from './-news-categories';
import { sectionErrorKey, sectionTitle, type Errors, type Section } from './-news-draft';

/** Part of a section that takes the focus after the list changed. */
export type SectionFocus = 'header' | 'first' | 'up' | 'down';

type RowProps = {
  section: Section;
  /** The section as loaded, for the types of its IDs; absent for a new one. */
  loaded: NewsSectionProjection | undefined;
  position: number;
  count: number;
  selected: AppVersionRange;
  categories: NewsCategories;
  editable: boolean;
  errors: Errors;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focus: SectionFocus | undefined;
  onFocused: () => void;
  onChange: (next: Partial<Section>) => void;
  onMove: (step: 1 | -1) => void;
  onRemove: () => void;
};

const textKeys = ['title', 'titleDetail', 'button'] as const;

/** „3 Kategorien“, „Kategorie Amtsblatt“ or „Alle Nachrichten“ (Figma frame 02). */
const categoryLabel = ({ categoryId, indexCategoryIds = [] }: Section, categories: NewsCategories) => {
  if (indexCategoryIds.length > 1)
    return text('news.sections.categoryCount', { count: indexCategoryIds.length });
  const id = categoryId ?? indexCategoryIds[0];
  return id === undefined ? text('news.sections.allNews') : categories.headerOf(id);
};

/** One section: closed as „Position · Überschrift · Kategorie“, open with its fields and actions. */
export function NewsSectionRow(props: RowProps) {
  const { section, position, count, errors, open, focus, onFocused } = props;
  const header = React.useRef<HTMLButtonElement>(null);
  const content = React.useRef<HTMLDivElement>(null);
  const up = React.useRef<HTMLButtonElement>(null);
  const down = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (!focus) return;
    // At the edge the used button is disabled; its neighbour keeps the focus in the section.
    const usable = (first: typeof up, second: typeof up) =>
      first.current?.disabled ? second.current : first.current;
    const target = {
      header: () => header.current,
      first: () => content.current?.querySelector('input'),
      up: () => usable(up, down),
      down: () => usable(down, up),
    }[focus]();
    target?.focus();
    onFocused();
  }, [focus, onFocused]);
  const invalid = newsSections.keyNames.some((key) => errors[sectionErrorKey(section.uid, key)]);
  return (
    <StudioDisclosure
      headerRef={header}
      title={text('news.sections.header', {
        position,
        title: sectionTitle(section),
        categories: categoryLabel(section, props.categories),
      })}
      badge={invalid ? text('common.tabError') : undefined}
      open={open}
      onOpenChange={props.onOpenChange}
    >
      <div ref={content} className="space-y-4">
        <SectionFields {...props} />
        {props.editable && (
          <div className="flex flex-wrap gap-2">
            <Button
              ref={up}
              type="button"
              variant="secondary"
              className="w-[176px]"
              disabled={position === 1}
              onClick={() => props.onMove(-1)}
            >
              {text('news.sections.up')}
            </Button>
            <Button
              ref={down}
              type="button"
              variant="secondary"
              className="w-[176px]"
              disabled={position === count}
              onClick={() => props.onMove(1)}
            >
              {text('news.sections.down')}
            </Button>
            <Button type="button" variant="tertiary" className="w-[176px]" onClick={props.onRemove}>
              {text('news.sections.remove')}
            </Button>
          </div>
        )}
      </div>
    </StudioDisclosure>
  );
}

function SectionFields({
  section,
  loaded,
  selected,
  categories,
  editable,
  errors,
  onChange,
}: RowProps) {
  const id = React.useId();
  const label = (key: NewsSectionKey) => text(`news.sections.fields.${key}`);
  const help = (key: NewsSectionKey) => text(`news.sections.fields.${key}Help`);
  const error = (key: NewsSectionKey) => errors[sectionErrorKey(section.uid, key)];
  const { minAppVersion } = newsSections.keys.indexCategoryIds;
  const furtherEffect = minAppVersionEffect(selected, minAppVersion);
  const furtherHelp = effectHelp(furtherEffect, minAppVersion, [help('indexCategoryIds')]);
  const ready = categories.status === 'ready';
  const storedIds = loaded?.indexCategoryIds ?? [];
  const further = section.indexCategoryIds ?? [];
  // The stored ID stays offered after another choice, also without a category of its own.
  const single = [section.categoryId, loaded?.categoryId].filter(
    (value, index, all) => value !== undefined && all.map(String).indexOf(String(value)) === index
  ) as NonNullable<Section['categoryId']>[];
  const kept = [...further, ...storedIds].filter(
    (value, index, all) => all.map(String).indexOf(String(value)) === index
  );
  return (
    <>
      {textKeys.map((key) => (
        <ValueRow
          key={key}
          label={label(key)}
          help={help(key)}
          input="text"
          stored={undefined}
          value={section[key]}
          editable={editable}
          removable={false}
          error={error(key)}
          onChange={(next) => onChange({ [key]: next })}
        />
      ))}
      <div className="space-y-2">
        <label htmlFor={`${id}-category`} className="block text-sm font-medium">
          {label('categoryId')}
        </label>
        <SearchableSelect
          id={`${id}-category`}
          label={label('categoryId')}
          showLabel={false}
          value={section.categoryId === undefined ? '' : String(section.categoryId)}
          placeholder={text('news.sections.allNews')}
          searchPlaceholder={text('news.categories.search')}
          emptyText={text('news.categories.empty')}
          options={[
            { value: '', label: text('news.sections.allNews') },
            ...categories.optionsWith(single),
          ]}
          disabled={!editable || !ready}
          describedBy={`${id}-category-value ${id}-category-help`}
          onValueChange={(value) =>
            onChange({
              categoryId: value
                ? typedCategoryId(value, loaded?.categoryId === undefined ? [] : [loaded.categoryId])
                : undefined,
            })
          }
        />
        {/* The label replaces the button's text, so the chosen category is read as description. */}
        <span id={`${id}-category-value`} className="sr-only">
          {section.categoryId === undefined
            ? text('news.sections.allNews')
            : categories.nameOf(section.categoryId)}
        </span>
        <p id={`${id}-category-help`} className="text-xs text-muted-foreground">
          {help('categoryId')}
        </p>
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-further`} className="block text-sm font-medium">
          {label('indexCategoryIds')}
        </label>
        <SearchableMultiSelect
          id={`${id}-further`}
          aria-describedby={`${id}-further-help`}
          value={further.map(String)}
          options={categories.optionsWith(kept)}
          placeholder={text('news.categories.search')}
          searchLabel={text('news.categories.search')}
          emptyText={text('news.categories.empty')}
          removeLabel={(name) => text('news.categories.remove', { name })}
          unavailableText=""
          disabled={!editable || !ready || furtherEffect === 'none'}
          onValueChange={(values) => {
            const ids = typedCategoryIds(values, storedIds);
            onChange({ indexCategoryIds: ids.length ? ids : undefined });
          }}
        />
        <p id={`${id}-further-help`} className="text-xs text-muted-foreground">
          {furtherHelp}
        </p>
      </div>
    </>
  );
}
