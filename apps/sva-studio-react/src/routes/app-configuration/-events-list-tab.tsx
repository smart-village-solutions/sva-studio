import { StudioNotice } from '@sva/studio-ui-react';
import { text } from './-module-page';
import { effectHelp, FormCard, SwitchRow } from './-module-fields';
import { EventsValueRow, minAppVersionOf, switchHelp, type EventsTabProps } from './-events-tab';

/** Weitere Inhalte im Kalender: shown, never changed (decision 6; Figma frames 01 and 06). */
function CalendarSources({ tab }: { tab: EventsTabProps }) {
  const stored = tab.fields.eventsCalendarSources;
  if (stored?.state === 'unsupported')
    return (
      <StudioNotice tone="info" title={text('events.list.sourcesTitle')}>
        {text('events.list.sourcesUnreadable')}
      </StudioNotice>
    );
  if (stored?.state !== 'value' || !Array.isArray(stored.value) || stored.value.length === 0)
    return null;
  const effect = tab.effectOf('eventsCalendarSources');
  return (
    <StudioNotice tone="info" title={text('events.list.sourcesTitle')}>
      {effectHelp(effect, minAppVersionOf('eventsCalendarSources'), [
        text('events.list.sourcesText', {
          // Each type in the quotes of the language, so no quote mark lives in code.
          types: stored.value.map((type) => text('events.list.sourceItem', { type })).join(', '),
        }),
      ])}
    </StudioNotice>
  );
}

/** Tab „Liste und Kalender“ (Figma frame 01). */
export function EventsListTab({ tab }: { tab: EventsTabProps }) {
  const { draft, fields } = tab;
  const toggleEffect = tab.effectOf('eventsCalendarToggle');
  const subListEffect = tab.effectOf('eventsCalendarSubList');
  return (
    <FormCard title={text('events.list.tab')} description={text('events.list.description')}>
      <SwitchRow
        label={text('events.list.toggle')}
        help={switchHelp(toggleEffect, 'eventsCalendarToggle', draft.calendarToggle, [
          { appDefault: text('events.list.toggleDefault') },
        ])}
        value={draft.calendarToggle}
        stored={fields.eventsCalendarToggle}
        editable={tab.editableFor('eventsCalendarToggle')}
        difference={tab.differ('eventsCalendarToggle')}
        onChange={(calendarToggle) => tab.onChange({ calendarToggle })}
      />
      <SwitchRow
        label={text('events.list.subList')}
        help={switchHelp(subListEffect, 'eventsCalendarSubList', draft.subList, [
          text('events.list.subListHelp'),
          text('events.list.subListOff'),
        ])}
        value={draft.subList}
        stored={fields.eventsCalendarSubList}
        editable={tab.editableFor('eventsCalendarSubList')}
        difference={tab.differ('eventsCalendarSubList')}
        onChange={(subList) => tab.onChange({ subList })}
      />
      <EventsValueRow
        tab={tab}
        field="eventsCalendarDotCount"
        draftKey="dotCount"
        input="number"
        label={text('events.list.dotCount')}
        unit={text('events.list.dotCountUnit')}
        help={text('events.list.dotCountHelp')}
        appDefault={text('events.list.dotCountDefault')}
        nullHelp={text('events.list.dotCountNull')}
        placeholder="5"
      />
      <EventsValueRow
        tab={tab}
        field="eventsLimit"
        draftKey="limit"
        input="number"
        label={text('events.list.limit')}
        unit={text('events.list.limitUnit')}
        help={text('events.list.limitHelp')}
        appDefault={text('events.list.limitDefault')}
        nullHelp={text('events.list.limitNull')}
        placeholder="15"
        warning={
          tab.derived?.eventsHomeSectionHidden ? (
            <StudioNotice tone="warning" title={text('events.list.homeHiddenTitle')}>
              {text('events.list.homeHiddenText')}
            </StudioNotice>
          ) : undefined
        }
      />
      <CalendarSources tab={tab} />
    </FormCard>
  );
}
