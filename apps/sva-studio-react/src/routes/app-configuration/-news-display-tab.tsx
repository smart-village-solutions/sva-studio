import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import { text } from './-module-page';
import { ChoiceRow } from './-module-choice-row';
import { effectHelp, FormCard, ValueRow } from './-module-fields';
import {
  dateFormatLabel,
  dateFormatOptions,
  defaultDateFormat,
  isOwnDateFormat,
} from './-news-date-format';
import { chosenDate } from './-news-draft';
import type { NewsTabProps } from './-news-form';

/**
 * One date format (decision 2). Without a value the field shows what the app does; an empty value
 * in the file is its own state, because the app then shows the raw date.
 */
function DateRow({
  tab,
  field,
  draftKey,
  label,
  help,
}: {
  tab: NewsTabProps;
  field: 'newsListDateFormat' | 'newsDetailDateFormat';
  draftKey: 'listDate' | 'detailDate';
  label: string;
  help: string;
}) {
  const value = tab.draft[draftKey];
  const loaded = tab.initial[draftKey];
  const empty = value === null || value === '';
  const effect = tab.effectOf(field);
  const state = () => {
    if (empty) return [help, text('news.display.dateNull')];
    if (isOwnDateFormat(value)) return [text('news.display.ownFormatHelp')];
    if (value !== undefined) return [help];
    const appDefault = text('news.display.dateDefault', {
      example: dateFormatLabel(defaultDateFormat),
    });
    return [help, { appDefault }];
  };
  return (
    <ChoiceRow
      label={label}
      badge={empty ? text('common.emptyInFile') : undefined}
      help={effectHelp(effect, appConfigurationRegister[field].minAppVersion, state())}
      stored={tab.fields[field]}
      value={value}
      shown={value === undefined ? defaultDateFormat : ''}
      options={dateFormatOptions(loaded)}
      editable={tab.editableFor(field)}
      error={tab.errors[field]}
      difference={tab.differ(field)}
      onChange={(next) => tab.onChange({ [draftKey]: chosenDate(next, loaded) })}
    />
  );
}

/** Tab „Anzeige“ (Figma frames 01 and 03). */
export function NewsDisplayTab({ tab }: { tab: NewsTabProps }) {
  const effect = tab.effectOf('newsLimit');
  const { limit } = tab.draft;
  return (
    <FormCard title={text('news.display.tab')} description={text('news.display.description')}>
      <DateRow
        tab={tab}
        field="newsListDateFormat"
        draftKey="listDate"
        label={text('news.display.listDate')}
        help={text('news.display.listDateHelp')}
      />
      <DateRow
        tab={tab}
        field="newsDetailDateFormat"
        draftKey="detailDate"
        label={text('news.display.detailDate')}
        help={text('news.display.detailDateHelp')}
      />
      <ValueRow
        label={text('news.display.limit')}
        unit={text('news.display.limitUnit')}
        input="number"
        help={effectHelp(effect, appConfigurationRegister.newsLimit.minAppVersion, [
          text('news.display.limitHelp'),
          limit === null
            ? text('news.display.limitNull')
            : { appDefault: text('news.display.limitDefault') },
        ])}
        placeholder={effect === 'full' ? '15' : undefined}
        stored={tab.fields.newsLimit}
        value={limit}
        editable={tab.editableFor('newsLimit')}
        removable
        error={tab.errors.newsLimit}
        difference={tab.differ('newsLimit')}
        onChange={(next) => tab.onChange({ limit: next })}
      />
    </FormCard>
  );
}
