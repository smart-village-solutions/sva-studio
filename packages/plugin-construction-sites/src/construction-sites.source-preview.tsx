/** Source details shown next to the existing construction-site map. */
import { formatCalendarDate, usePluginTranslation } from '@sva/plugin-sdk';
import { StudioDetailCard } from '@sva/studio-ui-react';
import type { ConstructionSiteSourcePreview } from './contract.js';

export function ConstructionSiteSourceDetails({
  source,
}: {
  source: ConstructionSiteSourcePreview;
}) {
  const pt = usePluginTranslation('construction-sites');
  const periods = [
    ...source.periods,
    ...(source.dateRanges ?? []).map(({ dateStart, dateEnd, timeStart, timeEnd }) => {
      const start = [formatCalendarDate(dateStart), timeStart].filter(Boolean).join(' ');
      const end = [formatCalendarDate(dateEnd), timeEnd].filter(Boolean).join(' ');
      return start === end ? start : `${start} – ${end}`;
    }),
  ];
  const sections = [
    { label: pt('source.period'), values: [...new Set(periods)] },
    { label: pt('fields.restrictions'), values: source.restrictions },
  ].filter(({ values }) => values.length > 0);
  if (!sections.length && !source.links.length && !source.attribution) return null;

  return (
    <StudioDetailCard title={pt('source.title')}>
      <dl className="space-y-3 break-words text-sm">
        {sections.map(({ label, values }) => (
          <div key={label}>
            <dt className="font-medium">{label}</dt>
            {values.map((value) => (
              <dd className="whitespace-pre-line" key={value}>
                {value}
              </dd>
            ))}
          </div>
        ))}
        {source.links.length ? (
          <div>
            <dt className="font-medium">{pt('source.links')}</dt>
            {source.links.map(({ url, description }, index) => (
              <dd key={`${url}-${index}`}>
                <a className="text-primary underline" href={url}>
                  {description || url}
                </a>
              </dd>
            ))}
          </div>
        ) : null}
      </dl>
      {source.attribution ? (
        <p className="mt-3 text-xs text-muted-foreground">{source.attribution}</p>
      ) : null}
    </StudioDetailCard>
  );
}
