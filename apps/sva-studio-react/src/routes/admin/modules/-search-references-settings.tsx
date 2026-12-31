import React from 'react';
import { Badge, Button, Input, StudioDetailCard, Textarea } from '@sva/studio-ui-react';

import { t } from '../../../i18n';
import {
  referenceList,
  saveReference,
  type SaveReference,
  type SearchReference,
} from '../../../lib/search-references';
import { packagesMessages } from './-package-model';

const messages = `${packagesMessages}.references` as const;
const endpoint = '/api/v1/plugins/search/references';
type ReferenceList = ReturnType<typeof referenceList.parse>;

const ReferenceForm = ({
  entry,
  configured,
  saving,
  onSave,
  onCancel,
}: {
  entry?: SearchReference;
  configured: boolean;
  saving: boolean;
  onSave: (input: SaveReference, createId?: string) => void;
  onCancel: () => void;
}) => {
  const [errors, setErrors] = React.useState<string[]>([]);
  const createId = React.useRef<string | undefined>(undefined);
  const identity = entry && { id: entry.id, revision: entry.revision };
  const id = React.useId();
  const validate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const action = submitter instanceof HTMLButtonElement ? submitter.value : 'draft';
    const result = saveReference.safeParse({
      action,
      identity,
      title: data.get('title'),
      description: data.get('description'),
      url: data.get('url'),
      keywords: String(data.get('keywords') ?? '')
        .split(/\r?\n/u)
        .map((term) => term.trim())
        .filter(Boolean),
    });
    if (result.success) {
      setErrors([]);
      if (!entry) createId.current ??= crypto.randomUUID();
      onSave(result.data, createId.current);
    } else {
      setErrors(result.error.issues.map((issue) => String(issue.path[0])));
    }
  };
  const fieldError = (name: string) => (errors.includes(name) ? `${id}-${name}-error` : undefined);
  const error = (name: string) =>
    fieldError(name) ? (
      <span id={fieldError(name)} role="alert" className="text-sm text-destructive">
        {t(`${messages}.invalid.${name}`)}
      </span>
    ) : null;

  return (
    <form onSubmit={validate}>
      <fieldset disabled={saving} className="space-y-3">
        <h4 className="font-semibold">{t(`${messages}.${entry ? 'edit' : 'add'}`)}</h4>
        <label className="grid gap-1 text-sm font-medium">
          {t(`${messages}.title`)}
          <Input
            name="title"
            defaultValue={entry?.title}
            maxLength={160}
            required
            aria-describedby={fieldError('title')}
            aria-invalid={Boolean(fieldError('title'))}
          />
          {error('title')}
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {t(`${messages}.keywords`)}
          <Textarea
            name="keywords"
            rows={3}
            defaultValue={entry?.keywords.join('\n')}
            required
            maxLength={1620}
            aria-describedby={[`${id}-keywords-help`, fieldError('keywords')]
              .filter(Boolean)
              .join(' ')}
            aria-invalid={Boolean(fieldError('keywords'))}
          />
          <span id={`${id}-keywords-help`} className="text-muted-foreground">
            {t(`${messages}.keywordsHelp`)}
          </span>
          {error('keywords')}
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {t(`${messages}.description`)}
          <Input
            name="description"
            defaultValue={entry?.description}
            maxLength={500}
            required
            aria-describedby={fieldError('description')}
            aria-invalid={Boolean(fieldError('description'))}
          />
          {error('description')}
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {t(`${messages}.link`)}
          <Input
            name="url"
            type="url"
            defaultValue={entry?.url}
            maxLength={2048}
            required
            aria-describedby={fieldError('url')}
            aria-invalid={Boolean(fieldError('url'))}
          />
          {error('url')}
        </label>
        <div className="flex flex-wrap gap-2">
          {entry?.status !== 'published' ? (
            <Button type="submit" value="draft" variant="secondary" disabled={saving}>
              {t(`${messages}.saveDraft`)}
            </Button>
          ) : null}
          <Button type="submit" value="published" disabled={saving || !configured}>
            {t(`${messages}.${entry?.status === 'published' ? 'savePublished' : 'publish'}`)}
          </Button>
          <Button type="button" variant="tertiary" onClick={onCancel} disabled={saving}>
            {t(`${messages}.cancel`)}
          </Button>
        </div>
      </fieldset>
    </form>
  );
};

const ReferenceItems = ({
  items,
  canEdit,
  edit,
  withdraw,
}: {
  items: readonly SearchReference[];
  canEdit: boolean;
  edit: (entry: SearchReference) => void;
  withdraw: (entry: SearchReference) => void;
}) => {
  if (!items.length) return <p>{t(`${messages}.empty`)}</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((entry) => (
        <li key={entry.id} className="space-y-2 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <a
              className="break-all font-medium text-primary underline"
              href={entry.url}
              rel="noreferrer"
            >
              {entry.title}
            </a>
            <Badge variant="outline">{t(`${messages}.status.${entry.status}`)}</Badge>
          </div>
          <p className="text-sm">{entry.description}</p>
          <p className="text-sm text-muted-foreground">{entry.keywords.join(', ')}</p>
          {entry.indexing !== 'none' ? (
            <p className="text-sm">{t(`${messages}.index.${entry.indexing}`)}</p>
          ) : null}
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                aria-label={t(`${messages}.editItem`, { title: entry.title })}
                onClick={() => edit(entry)}
              >
                {t(`${messages}.edit`)}
              </Button>
              {entry.status === 'published' ||
              (entry.status === 'withdrawn' && entry.indexing === 'failed') ? (
                <Button
                  type="button"
                  variant="tertiary"
                  aria-label={t(`${messages}.withdrawItem`, { title: entry.title })}
                  onClick={() => withdraw(entry)}
                >
                  {t(`${messages}.withdraw`)}
                </Button>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
};

const useReferenceList = (setError: (key: string) => void) => {
  const [list, setList] = React.useState<ReferenceList>();
  const [loading, setLoading] = React.useState(false);
  const controller = React.useRef<AbortController | null>(null);

  const refresh = React.useCallback(
    async (after?: string) => {
      controller.current?.abort();
      const request = new AbortController();
      controller.current = request;
      setLoading(true);
      try {
        const cursor = after ? `?${new URLSearchParams({ after })}` : '';
        const response = await fetch(endpoint + cursor, { signal: request.signal });
        if (!response.ok) throw new Error('reference_list_unavailable');
        const page = referenceList.parse(await response.json());
        if (!request.signal.aborted) {
          setList((previous) => ({
            ...page,
            items: after ? [...(previous?.items ?? []), ...page.items] : page.items,
          }));
          setError('');
        }
      } catch {
        if (!request.signal.aborted) setError('loadError');
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    },
    [setError]
  );
  React.useEffect(() => {
    void refresh();
    return () => controller.current?.abort();
  }, [refresh]);
  return { list, loading, refresh };
};

export const SearchReferencesSettings = ({ canManage }: { canManage: boolean }) => {
  const [editing, setEditing] = React.useState<SearchReference | 'new'>();
  const [confirmWithdrawal, setConfirmWithdrawal] = React.useState<SearchReference>();
  const [feedback, setFeedback] = React.useState('');
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const { list, loading, refresh } = useReferenceList(setError);

  const save = async (input: SaveReference, createId?: string) => {
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(createId ? { 'Idempotency-Key': createId } : {}),
        },
        body: JSON.stringify(input),
      });
      if (response.status === 409) {
        setError('conflict');
      } else if (!response.ok) {
        setError('saveError');
      } else {
        setEditing(undefined);
        setConfirmWithdrawal(undefined);
        setFeedback(`saved.${input.action}`);
        await refresh();
      }
    } catch {
      setError('saveError');
    } finally {
      setSaving(false);
    }
  };

  return (
    <StudioDetailCard
      title={t(`${messages}.heading`)}
      description={t(`${messages}.intro`)}
      className="max-w-3xl"
    >
      {list && !list.configured ? <p className="text-sm">{t(`${messages}.indexMissing`)}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {t(`${messages}.${error}`)}
        </p>
      ) : null}
      <p role="status" className="text-sm text-muted-foreground" hidden={!loading && !feedback}>
        {loading ? t(`${messages}.loading`) : feedback ? t(`${messages}.${feedback}`) : null}
      </p>
      <div className="flex flex-wrap gap-2">
        {canManage && list && !editing && !confirmWithdrawal ? (
          <Button type="button" onClick={() => setEditing('new')}>
            {t(`${messages}.add`)}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          disabled={loading || saving}
          onClick={() => void refresh()}
        >
          {t(`${messages}.refresh`)}
        </Button>
      </div>
      {editing ? (
        <ReferenceForm
          key={editing === 'new' ? 'new' : editing.id}
          entry={editing === 'new' ? undefined : editing}
          configured={Boolean(list?.configured)}
          saving={saving}
          onSave={(input, createId) => void save(input, createId)}
          onCancel={() => setEditing(undefined)}
        />
      ) : null}
      {confirmWithdrawal ? (
        <div className="space-y-2 rounded-md border border-border p-3">
          <p>{t(`${messages}.confirmWithdrawal`, { title: confirmWithdrawal.title })}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={saving}
              onClick={() =>
                void save({
                  action: 'withdrawn',
                  identity: { id: confirmWithdrawal.id, revision: confirmWithdrawal.revision },
                })
              }
            >
              {t(`${messages}.withdraw`)}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => setConfirmWithdrawal(undefined)}
            >
              {t(`${messages}.cancel`)}
            </Button>
          </div>
        </div>
      ) : null}
      {list ? (
        <ReferenceItems
          items={list.items}
          canEdit={canManage && !editing && !confirmWithdrawal}
          edit={setEditing}
          withdraw={setConfirmWithdrawal}
        />
      ) : null}
      {list?.next ? (
        <Button
          type="button"
          variant="secondary"
          disabled={loading}
          onClick={() => void refresh(list.next)}
        >
          {t(`${messages}.more`)}
        </Button>
      ) : null}
    </StudioDetailCard>
  );
};
