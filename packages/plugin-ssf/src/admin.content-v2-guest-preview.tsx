import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, StudioSection } from '@sva/studio-ui-react';
import { useMemo } from 'react';
import type { SsfGuestLanguage } from './admin.content-v2-runtime-fields.js';

const introductionText = (html: string) => {
  // Read text from an inert fragment. Guest markup and images never enter the Studio document.
  const fragment = document.createElement('template');
  fragment.innerHTML = html;
  for (const hidden of fragment.content.querySelectorAll('script, style')) hidden.remove();
  for (const image of fragment.content.querySelectorAll('img')) image.replaceWith(image.alt);
  for (const block of fragment.content.querySelectorAll(
    'p, div, li, br, h1, h2, h3, h4, h5, h6, tr'
  ))
    block.after('\n');
  return fragment.content.textContent?.trim();
};

export function GuestContentPreview({
  language,
  active,
  canFollowLinks,
}: {
  language: SsfGuestLanguage;
  active: boolean;
  canFollowLinks: boolean;
}) {
  const pt = usePluginTranslation('ssf');
  const introduction = useMemo(
    () => introductionText(language.guest.explanationHtml),
    [language.guest.explanationHtml]
  );
  return (
    <StudioSection
      className="self-start rounded-lg border border-border-subtle bg-card p-4 sm:p-6"
      title={`${language.staffName} · ${pt('administration.sections.guests')}`}
      description={active ? undefined : pt('administration.templatePreview')}
    >
      <dl className="space-y-3 break-words">
        <div>
          <dt className="text-sm text-muted-foreground">{pt('v2.guestExplanation')}</dt>
          <dd className="whitespace-pre-line" lang={language.locale}>
            {introduction}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{pt('administration.pages.feedback')}</dt>
          <dd lang={language.locale}>{language.feedback.headline}</dd>
        </div>
      </dl>
      {active && canFollowLinks ? (
        <div className="flex flex-wrap gap-2">
          {(['appearance', 'feedback'] as const).map((page) => (
            <Button asChild key={page} variant="secondary">
              <a href={`/plugins/ssf/${page}#guest=${encodeURIComponent(language.locale)}`}>
                {pt(`administration.guestLinks.${page}`)}
              </a>
            </Button>
          ))}
        </div>
      ) : !canFollowLinks ? (
        <p className="text-sm text-muted-foreground">{pt('administration.finishEditing')}</p>
      ) : null}
    </StudioSection>
  );
}
