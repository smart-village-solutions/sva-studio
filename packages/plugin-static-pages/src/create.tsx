import { useSearch } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Input,
  StudioDetailCard,
  StudioDetailPageTemplate,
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
  t,
}: {
  actions: ReturnType<typeof useCreateActions>;
  source?: Detail;
  t: Translator;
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
      <StudioDetailCard title={t('create.contentSection')}>
        <StudioField
          {...keyField}
          label={t('fields.name')}
          description={t('create.keyHelp')}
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
          t={t}
        />
        <Preview html={content} t={t} />
      </StudioDetailCard>
      <CreateVersionField actions={actions} source={source} t={t} />
    </>
  );
}

function CreateVersionField({
  actions,
  source,
  t,
}: {
  actions: ReturnType<typeof useCreateActions>;
  source?: Detail;
  t: Translator;
}) {
  const { version, setVersion, versionField, versionInput, locked, leaveGuard } = actions;
  return (
    <StudioDetailCard title={t('create.versionSection')}>
      <StudioField
        {...versionField}
        label={t('fields.version')}
        description={t(source ? 'create.copyVersionHelp' : 'create.versionHelp')}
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
    </StudioDetailCard>
  );
}

function CreateForm({ source, t }: { source?: Detail; t: Translator }) {
  const actions = useCreateActions(source, t);
  const { status, pending, locked, saveFeedback, publish, checkCreated } = actions;
  return (
    <StudioDetailPageTemplate
      title={t('actions.create')}
      actions={<Back t={t} />}
      description={t('create.effect')}
      primaryAction={
        <StudioSaveButton
          type="submit"
          form="static-page-create"
          disabled={locked}
          status={saveFeedback.status}
          labels={publishLabels(t, 'publish')}
        />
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
          t={t}
          onCheck={status === 'unconfirmed' ? () => void checkCreated() : undefined}
        />
        <CreateFields actions={actions} source={source} t={t} />
      </form>
    </StudioDetailPageTemplate>
  );
}

function CopyForm({ id, t }: { id: string; t: Translator }) {
  const query = useStudioTableQuery(['static-pages', id], (signal) => byId(id, signal));
  if (query.state === 'loading') return <StudioLoadingState>{t('loading')}</StudioLoadingState>;
  if (!query.data?.canCopy || query.error) return <StudioErrorState>{t('error')}</StudioErrorState>;
  return <CreateForm source={query.data} t={t} />;
}

export function StaticPagesCreate() {
  const t = usePluginTranslation('static-pages');
  const search = useSearch({ strict: false }) as { sourceId?: unknown };
  return typeof search.sourceId === 'string' && /^[1-9]\d*$/.test(search.sourceId) ? (
    <CopyForm id={search.sourceId} t={t} />
  ) : (
    <CreateForm t={t} />
  );
}
