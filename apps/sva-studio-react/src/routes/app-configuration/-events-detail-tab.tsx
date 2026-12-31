import { text } from './-module-page';
import { FormCard } from './-module-fields';
import { EventsValueRow, type EventsTabProps } from './-events-tab';

/** Tab „Detailansicht“ (Figma frame 02). */
export function EventsDetailTab({ tab }: { tab: EventsTabProps }) {
  return (
    <FormCard title={text('events.detail.tab')} description={text('events.detail.description')}>
      <EventsValueRow
        tab={tab}
        field="eventsDetailNumToRender"
        draftKey="numToRender"
        input="number"
        label={text('events.detail.numToRender')}
        unit={text('events.detail.numToRenderUnit')}
        help={text('events.detail.numToRenderHelp')}
        appDefault={text('events.detail.numToRenderDefault')}
        nullHelp={text('events.detail.numToRenderNull')}
        placeholder="15"
      />
      <EventsValueRow
        tab={tab}
        field="eventsDetailShowMoreLabel"
        draftKey="showMoreLabel"
        input="text"
        label={text('events.detail.showMore')}
        appDefault={text('events.detail.showMoreDefault')}
        nullHelp={text('events.detail.showMoreNull')}
        placeholder={text('events.detail.showMorePlaceholder')}
      />
    </FormCard>
  );
}
