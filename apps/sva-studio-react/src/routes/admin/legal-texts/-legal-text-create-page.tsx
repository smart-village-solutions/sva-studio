import {
  Button,
  LocalDateTimeInput,
  StudioDetailPageTemplate,
  StudioPersistentFormError,
  StudioNotice,
  StudioSaveButton,
  useStudioSaveFeedback,
} from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import React from 'react';

import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Card } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Select } from '../../../components/ui/select';
import { useLegalTexts } from '../../../hooks/use-legal-texts';
import { t } from '../../../i18n';
import { parseOptionalEditorDateTime } from '../../../lib/editor-date-time';
import type { CreateLegalTextPayload, IamHttpError } from '../../../lib/iam-api';
import { getStudioPermissionDenialMessage } from '../../../lib/studio-permission-denial-message';
import { LegalTextRichTextEditor } from './-legal-text-rich-text-editor';

type LegalTextStatus = 'draft' | 'valid' | 'archived';

const splitTargetIds = (value: string): string[] =>
  Array.from(
    new Set(
      value
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0)
    )
  );

const legalTextErrorMessage = (error: IamHttpError | null): string => {
  const permissionMessage = getStudioPermissionDenialMessage(error);
  if (permissionMessage) return permissionMessage;
  if (!error) {
    return t('admin.legalTexts.messages.error');
  }

  switch (error.code) {
    case 'forbidden':
      return t('admin.legalTexts.errors.forbidden');
    case 'csrf_validation_failed':
      return t('admin.legalTexts.errors.csrfValidationFailed');
    case 'rate_limited':
      return t('admin.legalTexts.errors.rateLimited');
    case 'conflict':
      return t('admin.legalTexts.errors.conflict');
    case 'not_found':
      return t('admin.legalTexts.errors.notFound');
    case 'database_unavailable':
      return t('admin.legalTexts.errors.databaseUnavailable');
    case 'invalid_request':
      return error.message && error.message !== `http_${error.status}`
        ? error.message
        : t('admin.legalTexts.errors.invalidRequest');
    default:
      return t('admin.legalTexts.messages.error');
  }
};

const emptyForm = () => ({
  name: '',
  legalTextVersion: '',
  locale: 'de-DE',
  contentHtml: '<p></p>',
  status: 'draft' as LegalTextStatus,
  publishedAt: '',
  targetRoleIds: '',
  targetGroupIds: '',
});

const useLegalTextCreatePage = () => {
  const legalTextsApi = useLegalTexts();
  const [formValues, setFormValues] = React.useState(emptyForm);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const saveFeedback = useStudioSaveFeedback();
  const [createdId, setCreatedId] = React.useState<string>();

  const saveLegalText = async () => {
    if (createdId) return;
    setValidationError(null);

    const publishedAt = parseOptionalEditorDateTime(formValues.publishedAt);
    if (publishedAt.kind === 'invalid') {
      setValidationError(t('admin.legalTexts.validation.publishedAtInvalid'));
      return;
    }
    if (formValues.status === 'valid' && publishedAt.kind === 'empty') {
      setValidationError(t('admin.legalTexts.validation.publishedAtRequired'));
      return;
    }

    const payload: CreateLegalTextPayload = {
      name: formValues.name.trim(),
      legalTextVersion: formValues.legalTextVersion.trim(),
      locale: formValues.locale.trim(),
      contentHtml: formValues.contentHtml.trim(),
      status: formValues.status,
      publishedAt: publishedAt.kind === 'value' ? publishedAt.value : undefined,
      targetRoleIds: splitTargetIds(formValues.targetRoleIds),
      targetGroupIds: splitTargetIds(formValues.targetGroupIds),
    };

    const operationId = saveFeedback.beginSaving();
    const created = await legalTextsApi.createLegalText(payload);
    if (!created) {
      saveFeedback.markFailed(operationId);
      return;
    }

    saveFeedback.markSaved(operationId);
    setCreatedId(created.id);
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void saveLegalText();
  };

  const updateFormValues: typeof setFormValues = (value) => {
    saveFeedback.markDirty();
    setFormValues(value);
  };

  return {
    createdId,
    formValues,
    legalTextsApi,
    onSubmit,
    retrySave: saveLegalText,
    saveStatus: saveFeedback.status,
    setFormValues: updateFormValues,
    validationError,
  };
};

export const LegalTextCreatePage = () => {
  const {
    createdId,
    formValues,
    legalTextsApi,
    onSubmit,
    retrySave,
    saveStatus,
    setFormValues,
    validationError,
  } = useLegalTextCreatePage();

  return (
    <StudioDetailPageTemplate
      title={t('admin.legalTexts.dialogs.createTitle')}
      description={t('admin.legalTexts.dialogs.createDescription')}
      actions={
        <Button asChild type="button" variant="secondary">
          <Link to="/admin/legal-texts">{t('admin.legalTexts.detail.backToList')}</Link>
        </Button>
      }
      primaryAction={
        !createdId ? (
          <StudioSaveButton
            type="submit"
            form="legal-text-create-form"
            status={saveStatus}
            labels={{
              idle: t('admin.legalTexts.actions.create'),
              saving: t('account.actions.saving'),
              saved: t('account.actions.saved'),
            }}
          />
        ) : undefined
      }
    >
      {createdId ? (
        <StudioNotice
          tone="success"
          title={t('account.actions.saved')}
          role="status"
          actions={
            <Button asChild>
              <Link
                to="/admin/legal-texts/$legalTextVersionId"
                params={{ legalTextVersionId: createdId }}
              >
                {t('account.actions.openDetails')}
              </Link>
            </Button>
          }
        />
      ) : (
        <Card className="space-y-4 p-4">
          <form
            id="legal-text-create-form"
            className="space-y-4"
            onSubmit={(event) => void onSubmit(event)}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="legal-text-create-name">{t('admin.legalTexts.fields.name')}</Label>
                <Input
                  id="legal-text-create-name"
                  value={formValues.name}
                  onChange={(event) =>
                    setFormValues((current) => ({ ...current, name: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="legal-text-create-version">
                  {t('admin.legalTexts.fields.legalTextVersion')}
                </Label>
                <Input
                  id="legal-text-create-version"
                  value={formValues.legalTextVersion}
                  onChange={(event) =>
                    setFormValues((current) => ({
                      ...current,
                      legalTextVersion: event.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="legal-text-create-locale">
                  {t('admin.legalTexts.fields.locale')}
                </Label>
                <Input
                  id="legal-text-create-locale"
                  value={formValues.locale}
                  onChange={(event) =>
                    setFormValues((current) => ({ ...current, locale: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="legal-text-create-status">
                  {t('admin.legalTexts.fields.status')}
                </Label>
                <Select
                  id="legal-text-create-status"
                  value={formValues.status}
                  onChange={(event) =>
                    setFormValues((current) => ({
                      ...current,
                      status: event.target.value as LegalTextStatus,
                    }))
                  }
                >
                  <option value="draft">{t('admin.legalTexts.status.draft')}</option>
                  <option value="valid">{t('admin.legalTexts.status.valid')}</option>
                  <option value="archived">{t('admin.legalTexts.status.archived')}</option>
                </Select>
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="legal-text-create-published">
                  {t('admin.legalTexts.fields.publishedAt')}
                </Label>
                <LocalDateTimeInput
                  label={t('admin.legalTexts.fields.publishedAt')}
                  id="legal-text-create-published"
                  value={formValues.publishedAt}
                  required={formValues.status === 'valid'}
                  onValueChange={(value) =>
                    setFormValues((current) => ({ ...current, publishedAt: value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="legal-text-create-role-targets">
                  {t('admin.legalTexts.fields.targetRoleIds')}
                </Label>
                <Input
                  id="legal-text-create-role-targets"
                  value={formValues.targetRoleIds}
                  onChange={(event) =>
                    setFormValues((current) => ({ ...current, targetRoleIds: event.target.value }))
                  }
                  placeholder={t('admin.legalTexts.fields.targetRoleIdsPlaceholder')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="legal-text-create-group-targets">
                  {t('admin.legalTexts.fields.targetGroupIds')}
                </Label>
                <Input
                  id="legal-text-create-group-targets"
                  value={formValues.targetGroupIds}
                  onChange={(event) =>
                    setFormValues((current) => ({ ...current, targetGroupIds: event.target.value }))
                  }
                  placeholder={t('admin.legalTexts.fields.targetGroupIdsPlaceholder')}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label id="legal-text-create-content-label" htmlFor="legal-text-create-content">
                {t('admin.legalTexts.fields.contentHtml')}
              </Label>
              <LegalTextRichTextEditor
                id="legal-text-create-content"
                labelId="legal-text-create-content-label"
                value={formValues.contentHtml}
                onChange={(contentHtml) =>
                  setFormValues((current) => ({ ...current, contentHtml }))
                }
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button asChild type="button" variant="secondary">
                <Link to="/admin/legal-texts">{t('account.actions.cancel')}</Link>
              </Button>
            </div>
          </form>
        </Card>
      )}

      {validationError ? (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertDescription>{validationError}</AlertDescription>
        </Alert>
      ) : null}
      {legalTextsApi.mutationError ? (
        <StudioPersistentFormError
          message={legalTextErrorMessage(legalTextsApi.mutationError)}
          retryLabel={t('account.actions.retry')}
          retryDisabled={saveStatus === 'saving'}
          onRetry={() => void retrySave()}
        />
      ) : null}
    </StudioDetailPageTemplate>
  );
};
