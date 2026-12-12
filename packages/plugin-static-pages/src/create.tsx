import { useSearch } from '@tanstack/react-router';
import { useId } from 'react';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Input,
  StudioDetailPageTemplate,
  StudioEditSurface,
  StudioErrorState,
  StudioField,
  StudioLoadingState,
  StudioSaveButton,
  useStudioTableQuery,
} from '@sva/studio-ui-react';
import { Back, Editor, Preview, PublishResult, publishLabels } from './editor-controls.js';
import { byId, type Detail, type Translator } from './static-pages-api.js';
import { useCreateActions } from './create-actions.js';

function CreateFields({
  actions,
  source,
  pt,
}: {
  actions: ReturnType<typeof useCreateActions>;
  source?: Detail;
  pt: Translator;
}) {
  const {
    key,
    setKey,
    content,
    setContent,
    keyInput,
    locked,
    normalizedKey,
    keyField,
    leaveGuard,
  } = actions;
  return (
    <>
      <section className="space-y-4">
        <h2 className="text-base font-semibold">{pt('create.contentSection')}</h2>
        <StudioField
          {...keyField}
          label={pt('fields.name')}
          description={pt('create.keyHelp')}
          required
        >
          <Input
            ref={keyInput}
            name="name"
            autoComplete="off"
            spellCheck={false}
            required
            readOnly={Boolean(source)}
            disabled={locked}
            value={key}
            onBlur={() => {
              if (!source && !locked) setKey(normalizedKey);
            }}
            onChange={(event) => {
              leaveGuard.markChanged();
              setKey(event.currentTarget.value);
            }}
          />
        </StudioField>
        <Editor
          value={content}
          setValue={(next) => {
            leaveGuard.markChanged();
            setContent(next);
          }}
          disabled={locked}
          pt={pt}
        />
        <Preview html={content} pt={pt} />
      </section>
      <CreateVersionField actions={actions} source={source} pt={pt} />
    </>
  );
}

function CreateVersionField({
  actions,
  source,
  pt,
}: {
  actions: ReturnType<typeof useCreateActions>;
  source?: Detail;
  pt: Translator;
}) {
  const { version, setVersion, versionField, versionInput, locked, leaveGuard } = actions;
  return (
    <section className="space-y-4">
      <h2 className="text-base font-semibold">{pt('create.versionSection')}</h2>
      <StudioField
        {...versionField}
        label={pt('fields.version')}
        description={pt(source ? 'create.copyVersionHelp' : 'create.versionHelp')}
        required={Boolean(source)}
      >
        <Input
          ref={versionInput}
          name="version"
          autoComplete="off"
          spellCheck={false}
          required={Boolean(source)}
          disabled={locked}
          value={version}
          onChange={(event) => {
            leaveGuard.markChanged();
            setVersion(event.currentTarget.value.trim());
          }}
        />
      </StudioField>
    </section>
  );
}

function CreateForm({ source, pt }: { source?: Detail; pt: Translator }) {
  const actions = useCreateActions(source, pt);
  const { status, pending, locked, saveFeedback, publish, checkCreated } = actions;
  return (
    <StudioDetailPageTemplate
      stickyActions
      title={pt(source ? 'actions.copy' : 'actions.create')}
      description={pt('create.effect')}
      primaryAction={
        <div className="flex flex-wrap justify-end gap-3">
          <Back pt={pt} cancel />
          <StudioSaveButton
            type="submit"
            form="static-page-create"
            disabled={locked}
            status={saveFeedback.status}
            labels={publishLabels(pt, 'publish')}
          />
        </div>
      }
    >
      <form
        className="space-y-5"
        id="static-page-create"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void publish();
        }}
      >
        <PublishResult
          status={status}
          pending={pending}
          pt={pt}
          onCheck={status === 'unconfirmed' ? () => void checkCreated() : undefined}
        />
        <StudioEditSurface>
          <CreateFields actions={actions} source={source} pt={pt} />
        </StudioEditSurface>
      </form>
    </StudioDetailPageTemplate>
  );
}

function CopyForm({ id, pt }: { id: string; pt: Translator }) {
  const copySession = useId();
  const query = useStudioTableQuery(['static-pages', id, 'copy', copySession], (signal) =>
    byId(id, signal)
  );
  if (query.state === 'loading') return <StudioLoadingState>{pt('loading')}</StudioLoadingState>;
  if (!query.data?.canCopy || query.error)
    return <StudioErrorState>{pt('error')}</StudioErrorState>;
  return <CreateForm source={query.data} pt={pt} />;
}

export function StaticPagesCreate() {
  const pt = usePluginTranslation('static-pages');
  const search = useSearch({ strict: false }) as { sourceId?: unknown };
  return typeof search.sourceId === 'string' && /^[1-9]\d*$/.test(search.sourceId) ? (
    <CopyForm id={search.sourceId} pt={pt} />
  ) : (
    <CreateForm pt={pt} />
  );
}
