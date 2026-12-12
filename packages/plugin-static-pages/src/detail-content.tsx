import { Link } from '@tanstack/react-router';
import { Button, Select, StudioDetailCard, StudioField, Textarea } from '@sva/studio-ui-react';
import { Editor } from './editor-controls.js';
import type { useDetailActions } from './detail-actions.js';
import { type Detail, type Variant, type Translator, versionLabel } from './static-pages-api.js';

type Props = {
  page: Detail;
  variants: Variant[];
  actions: ReturnType<typeof useDetailActions>;
  pt: Translator;
};

function VariantSwitch({
  openId,
  allowed,
  pending,
  publish,
  go,
  stay,
  pt,
}: {
  openId: string;
  allowed: boolean;
  pending: boolean;
  publish: (id: string) => Promise<void>;
  go: (id: string) => void;
  stay: () => void;
  pt: Translator;
}) {
  return (
    <section className="space-y-2" aria-label={pt('switch.title')}>
      <p>{pt('switch.title')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!allowed} onClick={() => void publish(openId)}>
          {pt('switch.publish')}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => go(openId)}>
          {pt('switch.discard')}
        </Button>
        <Button type="button" variant="tertiary" onClick={() => stay()}>
          {pt('switch.stay')}
        </Button>
      </div>
    </section>
  );
}

export function DetailContent({ page, variants, actions, pt }: Props) {
  const {
    allowed,
    dirty,
    go,
    pending,
    publish,
    variantTarget: openId,
    setVariantTarget: setOpenId,
  } = actions;
  return (
    <div className="space-y-5">
      <StudioDetailCard title={pt('sections.variant')}>
        <div className="flex flex-wrap items-end gap-3">
          <StudioField id="static-page-variant" label={pt('fields.selection')}>
            <Select
              id="static-page-variant"
              value={openId ?? page.id}
              disabled={pending}
              onChange={(event) => {
                const next = event.currentTarget.value;
                if (next === page.id) setOpenId(null);
                else if (dirty) setOpenId(next);
                else go(next);
              }}
            >
              {variants.map((item) => (
                <option key={item.id} value={item.id}>
                  {versionLabel(item.version, pt)}
                </option>
              ))}
            </Select>
          </StudioField>
          {page.canCopy ? (
            <Button asChild variant="secondary">
              <Link
                to="/admin/static-pages/new"
                search={(previous: Record<string, unknown>) => ({ ...previous, sourceId: page.id })}
                state={(previous) => previous}
              >
                {pt('actions.copy')}
              </Link>
            </Button>
          ) : null}
        </div>

        {openId ? (
          <VariantSwitch
            openId={openId}
            allowed={allowed}
            pending={pending}
            publish={publish}
            go={go}
            stay={() => setOpenId(null)}
            pt={pt}
          />
        ) : null}
      </StudioDetailCard>
      <PageText page={page} actions={actions} pt={pt} />
    </div>
  );
}

function PageText({ page, actions, pt }: Omit<Props, 'variants'>) {
  const { allowed, value, markDirty, setValue, freshContent } = actions;
  return (
    <StudioDetailCard title={pt('sections.editor')}>
      {page.canEditHtml ? (
        <Editor
          value={value}
          setValue={(next) => {
            markDirty();
            setValue(next);
          }}
          disabled={!allowed}
          pt={pt}
        />
      ) : (
        <>
          <p role="status">{pt('outcome.unsupported')}</p>
          <StudioField id="static-page-stored-source" label={pt('fields.htmlSource')}>
            <Textarea id="static-page-stored-source" value={value} readOnly rows={8} />
          </StudioField>
        </>
      )}
      {freshContent !== undefined && freshContent !== value ? (
        <details className="space-y-3">
          <summary className="cursor-pointer text-sm">{pt('outcome.current')}</summary>
          <StudioField id="static-page-current-source" label={pt('fields.htmlSource')}>
            <Textarea id="static-page-current-source" value={freshContent} readOnly rows={8} />
          </StudioField>
        </details>
      ) : null}
    </StudioDetailCard>
  );
}
