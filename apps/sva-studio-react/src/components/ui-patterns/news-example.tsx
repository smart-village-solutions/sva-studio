import {
  Button,
  Input,
  StudioConfirmDialog,
  StudioDetailPageTemplate,
  StudioEditSurface,
  StudioEditorLeaveGuardProvider,
  StudioField,
  StudioFormActionBar,
  StudioListPageTemplate,
  StudioNotice,
  StudioPersistentFormError,
  StudioResourceHeader,
  StudioSaveButton,
  StudioStatusBadge,
  Textarea,
  useStudioEditorLeaveGuard,
  useStudioSaveFeedback,
  type StudioEditorLeaveGuardRegister,
  type StudioSaveButtonLabels,
} from '@sva/studio-ui-react';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';

import { t } from '../../i18n';
import type { ExampleProps } from './catalog';
import {
  demoRecords,
  ExampleTable,
  initialDemoListContext,
  type DemoRecord,
} from './example-table';

export const demoSaveLabels = (): StudioSaveButtonLabels => ({
  idle: t('uiPatterns.fixture.primary'),
  saving: t('uiPatterns.fixture.saving'),
  saved: t('uiPatterns.fixture.saved'),
});

function NewsEditor({
  row,
  startDirty,
  onSave,
  onReturn,
}: Readonly<{
  row: DemoRecord;
  startDirty: boolean;
  onSave: (value: DemoRecord) => void;
  onReturn: () => void;
}>) {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const dirtyCheck = useRef<() => boolean>(() => false);
  const editor = useRef<HTMLDivElement>(null);

  const register: StudioEditorLeaveGuardRegister = useCallback((check) => {
    dirtyCheck.current = check;
    return () => {
      dirtyCheck.current = () => false;
    };
  }, []);

  useEffect(() => {
    editor.current?.focus();
  }, []);

  const requestReturn = () => {
    if (dirtyCheck.current()) setConfirmLeave(true);
    else onReturn();
  };

  return (
    <StudioEditorLeaveGuardProvider register={register}>
      <div
        ref={editor}
        tabIndex={-1}
        id="ui-patterns-news-detail"
        className="space-y-4 focus:outline-none"
      >
        <nav aria-label={t('shell.breadcrumbs.ariaLabel')}>
          <ol className="flex flex-wrap gap-2 text-sm text-muted-foreground">
            <li>
              <a
                href="#ui-patterns-news-list"
                className="text-primary underline"
                onClick={(event: MouseEvent) => {
                  event.preventDefault();
                  requestReturn();
                }}
              >
                {t('uiPatterns.fixture.return')}
              </a>
            </li>
            <li aria-current="page">{row.title}</li>
          </ol>
        </nav>
        <StudioDetailPageTemplate title={t('uiPatterns.fixture.edit')} titleAs="h3">
          <StudioResourceHeader
            title={row.title}
            titleAs="h4"
            status={
              <StudioStatusBadge tone={row.published ? 'success' : 'neutral'}>
                {t(row.published ? 'uiPatterns.fixture.published' : 'uiPatterns.fixture.draft')}
              </StudioStatusBadge>
            }
          />
          <NewsForm row={row} startDirty={startDirty} onSave={onSave} onReturn={requestReturn} />
        </StudioDetailPageTemplate>
        <StudioConfirmDialog
          open={confirmLeave}
          title={t('uiPatterns.fixture.discardTitle')}
          description={t('uiPatterns.fixture.discardBody')}
          confirmLabel={t('uiPatterns.fixture.discard')}
          cancelLabel={t('uiPatterns.fixture.cancel')}
          onConfirm={onReturn}
          onCancel={() => setConfirmLeave(false)}
        />
      </div>
    </StudioEditorLeaveGuardProvider>
  );
}

function NewsForm({
  row,
  startDirty,
  onSave,
  onReturn,
}: Readonly<{
  row: DemoRecord;
  startDirty: boolean;
  onSave: (row: DemoRecord) => void;
  onReturn: () => void;
}>) {
  const [title, setTitle] = useState(startDirty ? t('uiPatterns.fixture.text') : row.title);
  const savedBody = row.body ?? t('uiPatterns.fixture.longText');
  const [body, setBody] = useState(savedBody);
  const [fail, setFail] = useState(false);
  const dirty = title !== row.title || body !== savedBody;
  const guard = useStudioEditorLeaveGuard({ enabled: true, hasUnsavedChanges: dirty });
  const save = useStudioSaveFeedback();
  const [error, setError] = useState(false);

  const submit = (simulateError: boolean) => {
    if (!title.trim()) {
      setError(true);
      return;
    }
    const operation = save.beginSaving();
    if (simulateError) {
      setError(true);
      save.markFailed(operation);
      return;
    }
    const revision = guard.captureRevision();
    onSave({ ...row, title: title.trim(), body });
    setTitle(title.trim());
    guard.acknowledgeSaved(revision);
    setError(false);
    save.markSaved(operation);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(fail);
      }}
    >
      <StudioEditSurface
        footer={
          <StudioFormActionBar>
            <Button type="button" variant="tertiary" onClick={onReturn}>
              {t(dirty ? 'uiPatterns.fixture.cancel' : 'uiPatterns.fixture.return')}
            </Button>
            <StudioSaveButton type="submit" status={save.status} labels={demoSaveLabels()} />
          </StudioFormActionBar>
        }
      >
        <StudioField id="pattern-news-title" label={t('uiPatterns.fixture.title')} required>
          <Input
            id="pattern-news-title"
            required
            value={title}
            onChange={(event) => {
              guard.markChanged();
              save.reset();
              setTitle(event.target.value);
            }}
          />
        </StudioField>
        <StudioField id="pattern-news-body" label={t('uiPatterns.fixture.body')}>
          <Textarea
            id="pattern-news-body"
            value={body}
            onChange={(event) => {
              guard.markChanged();
              save.reset();
              setBody(event.target.value);
            }}
          />
        </StudioField>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={fail}
            onChange={(event) => setFail(event.target.checked)}
          />
          {t('uiPatterns.fixture.tryFailure')}
        </label>
        {error ? (
          <StudioPersistentFormError
            message={t(title.trim() ? 'uiPatterns.fixture.error' : 'uiPatterns.fixture.blankError')}
            retryLabel={t('uiPatterns.fixture.retry')}
            onRetry={() => {
              setFail(false);
              submit(false);
            }}
          />
        ) : null}
        {save.status === 'saved' ? (
          <StudioNotice tone="success" title={t('uiPatterns.fixture.saved')} />
        ) : null}
      </StudioEditSurface>
    </form>
  );
}

export default function NewsExample({ state }: ExampleProps) {
  const [records, setRecords] = useState(demoRecords);
  const [list, setList] = useState(initialDemoListContext);
  const [tableState, setTableState] = useState(state === 'dirty' ? 'default' : state);
  const [opened, setOpened] = useState<string | undefined>(state === 'dirty' ? '1' : undefined);
  const listElement = useRef<HTMLDivElement>(null);
  const returnId = useRef<string>(undefined);
  const row = records.find(({ id }) => id === opened);

  useEffect(() => {
    if (opened || !returnId.current) return;
    const rowId = returnId.current;
    let focusFrame = 0;
    // Let the shared table select its wide or compact rendering before restoring focus.
    const layoutFrame = requestAnimationFrame(() => {
      focusFrame = requestAnimationFrame(() => {
        returnId.current = undefined;
        const active = document.activeElement;
        if (active && active !== document.body && active.id !== 'main-content') return;
        const list = listElement.current;
        const entries = Array.from(
          list?.querySelectorAll<HTMLAnchorElement>('[data-pattern-record]') ?? []
        );
        const entry = entries.find(
          (candidate) =>
            candidate.dataset.patternRecord === rowId && candidate.getClientRects().length > 0
        );
        (entry ?? list)?.focus();
      });
    });
    return () => {
      cancelAnimationFrame(layoutFrame);
      cancelAnimationFrame(focusFrame);
    };
  }, [opened]);

  if (row) {
    return (
      <NewsEditor
        key={row.id}
        row={row}
        startDirty={state === 'dirty'}
        onSave={(value) =>
          setRecords((all) => all.map((item) => (item.id === value.id ? value : item)))
        }
        onReturn={() => {
          returnId.current = row.id;
          setOpened(undefined);
        }}
      />
    );
  }

  return (
    <div id="ui-patterns-news-list" ref={listElement} tabIndex={-1} className="focus:outline-none">
      <StudioListPageTemplate
        title={t('uiPatterns.examples.news-draft.title')}
        titleAs="h3"
        description={t('uiPatterns.workflowIntro')}
      >
        <ExampleTable
          detailHref="#ui-patterns-news-detail"
          records={records}
          list={list}
          onListChange={setList}
          state={tableState}
          onOpen={(value) => setOpened(value.id)}
          onRecover={() => setTableState('default')}
        />
      </StudioListPageTemplate>
    </div>
  );
}
