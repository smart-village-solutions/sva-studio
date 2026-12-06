import React from 'react';
import { StudioEditorLeaveGuardProvider, StudioTableQueryProvider } from '@sva/studio-ui-react';
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSurveyEditorController } from '../src/surveys.editor-logic.js';
import type { SurveyDetailFormValues } from '../src/surveys.detail-form.js';

const createSurveyMock = vi.fn();
const getSurveyMock = vi.fn();
const updateSurveyMock = vi.fn();

vi.mock('../src/surveys.api.js', () => ({
  createSurvey: (...args: unknown[]) => createSurveyMock(...args),
  getSurvey: (...args: unknown[]) => getSurveyMock(...args),
  getSurveyDetail: (...args: unknown[]) =>
    getSurveyMock(...args).then((data) => ({ data, deviations: [], access: {} })),
  updateSurvey: (...args: unknown[]) => updateSurveyMock(...args),
}));

const pt = (key: string): string =>
  ({
    'messages.missingContentId': 'Keine Umfrage-ID vorhanden.',
    'messages.createSuccess': 'Umfrage wurde angelegt.',
    'messages.updateSuccess': 'Umfrage wurde gespeichert.',
    'messages.createError': 'Umfrage konnte nicht angelegt werden.',
    'messages.updateError': 'Umfrage konnte nicht gespeichert werden.',
    'messages.loadError': 'Umfrage konnte nicht geladen werden.',
  })[key] ?? key;

describe('useSurveyEditorController', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    getSurveyMock.mockReset();
  });

  it.each([false, true, 'default'] as const)(
    'leave guard retains survey changes during save and prevents duplicate create (%s)',
    async (editDuringSave) => {
      const expectsUnsaved = Boolean(editDuringSave);
      let check = () => false;
      const register = (next: () => boolean) => {
        check = next;
        return () => {
          check = () => false;
        };
      };
      let finishSave!: (value: unknown) => void;
      createSurveyMock.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishSave = resolve;
          })
      );
      const navigate = vi.fn(async () => {
        expect(check()).toBe(expectsUnsaved);
        if (editDuringSave) throw new Error('navigation failed');
      });
      const { result } = renderHook(
        () => {
          const methods = useForm<SurveyDetailFormValues>({
            defaultValues: createEmptyFormValues(),
          });
          const controller = useSurveyEditorController({
            mode: 'create',
            methods,
            pt,
            navigateToCreatedDetail: navigate,
            actingPrincipalType: 'user',
          });
          return { methods, controller };
        },
        {
          wrapper: ({ children }) =>
            React.createElement(StudioEditorLeaveGuardProvider, { register, children }),
        }
      );
      expect(check()).toBe(false);
      act(() => result.current.methods.setValue('title', 'Before save', { shouldDirty: true }));
      expect(check()).toBe(true);
      let pending!: Promise<void>;
      act(() => {
        pending = result.current.controller.submit();
      });
      await waitFor(() => expect(createSurveyMock).toHaveBeenCalledTimes(1));
      if (editDuringSave)
        act(() =>
          result.current.methods.setValue(
            'title',
            editDuringSave === 'default' ? '' : 'Newer title',
            { shouldDirty: true }
          )
        );
      await act(async () => {
        finishSave({
          id: 'survey-created',
          title: { de: 'Before save' },
          status: 'DRAFT',
          targetAreaIds: [],
          questions: [],
        });
        await pending;
      });
      expect(check()).toBe(expectsUnsaved);
      expect(result.current.methods.getValues('title')).toBe(
        editDuringSave === 'default' ? '' : editDuringSave ? 'Newer title' : 'Before save'
      );
      expect(result.current.controller.createdContentId).toBe('survey-created');
      if (editDuringSave)
        expect(result.current.controller.status).toEqual({
          kind: 'success',
          text: 'messages.createdNavigationError',
        });
      await act(async () => {
        await result.current.controller.submit();
      });
      expect(createSurveyMock).toHaveBeenCalledTimes(1);
    }
  );

  it('blocks edit submits without a content id before calling updateSurvey', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: {
          title: 'Bestandsumfrage',
          basis: {
            status: 'DRAFT',
            startAt: '',
            endAt: '',
            targetAreaIds: [],
          },
          content: {
            shortDescription: '',
            description: '',
            isAnonymous: false,
            showResultsInApp: false,
            resultVisibility: 'NONE',
            privacyNotice: '',
            transparencyNotice: '',
            questions: [],
          },
        },
      });

      return useSurveyEditorController({
        mode: 'edit',
        methods,
        pt,
        navigateToCreatedDetail: navigateToContentList,
        actingPrincipalType: 'user',
      });
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(updateSurveyMock).not.toHaveBeenCalled();
    expect(result.current.status).toEqual({ kind: 'error', text: 'Keine Umfrage-ID vorhanden.' });
    expect(navigateToContentList).not.toHaveBeenCalled();
  });

  it('resets loaded form state when edit mode is missing a content id', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    let methodsRef: ReturnType<typeof useForm<SurveyDetailFormValues>> | undefined;

    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: {
          title: 'Vorherige Umfrage',
          basis: {
            status: 'ACTIVE',
            startAt: '2026-07-01T08:00:00.000Z',
            endAt: '',
            targetAreaIds: ['district-1'],
          },
          content: {
            shortDescription: 'Kurztext',
            description: 'Detailtext',
            isAnonymous: true,
            showResultsInApp: true,
            resultVisibility: 'AFTER_SUBMISSION',
            privacyNotice: 'Datenschutz',
            transparencyNotice: 'Transparenz',
            questions: [],
          },
        },
      });
      methodsRef = methods;

      return useSurveyEditorController({
        mode: 'edit',
        methods,
        pt,
        navigateToCreatedDetail: navigateToContentList,
        actingPrincipalType: 'user',
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.loadedItem).toBeNull();
      expect(result.current.status).toEqual({ kind: 'error', text: 'Keine Umfrage-ID vorhanden.' });
    });

    expect(methodsRef?.getValues()).toEqual({
      title: '',
      basis: {
        status: 'DRAFT',
        startAt: '',
        endAt: '',
        targetAreaIds: [],
      },
      content: {
        shortDescription: '',
        description: '',
        isAnonymous: false,
        showResultsInApp: false,
        resultVisibility: 'NONE',
        privacyNotice: '',
        transparencyNotice: '',
        questions: [],
      },
    });
    expect(getSurveyMock).not.toHaveBeenCalled();
  });

  it('clears stale status when switching from edit to create mode', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    const { result, rerender } = renderHook(
      ({ mode, contentId }: { mode: 'edit' | 'create'; contentId?: string }) => {
        const methods = useForm<SurveyDetailFormValues>({
          defaultValues: createEmptyFormValues(),
        });

        return useSurveyEditorController({
          mode,
          contentId,
          methods,
          pt,
          navigateToCreatedDetail: navigateToContentList,
          actingPrincipalType: 'user',
        });
      },
      {
        initialProps: { mode: 'edit' as const },
      }
    );

    await waitFor(() => {
      expect(result.current.status).toEqual({ kind: 'error', text: 'Keine Umfrage-ID vorhanden.' });
    });

    rerender({ mode: 'create' });

    await waitFor(() => {
      expect(result.current.status).toBeNull();
      expect(result.current.isLoading).toBe(false);
      expect(result.current.loadedItem).toBeNull();
    });
  });

  it('waits for session verification before saving and preserves existing survey results', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    const existing = {
      id: 'survey-1',
      title: { de: 'Bestandsumfrage', en: 'Existing survey' },
      status: 'ACTIVE',
      isAnonymous: false,
      resultVisibility: 'NONE',
      showResultsInApp: false,
      targetAreaIds: [],
      questions: [],
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-02T08:00:00.000Z',
      results: {
        surveyId: 'survey-1',
        participationCount: 4,
        submissionCount: 3,
        questions: [],
      },
    };
    getSurveyMock.mockResolvedValueOnce(existing).mockResolvedValue({
      ...existing,
      title: { en: 'Existing survey', de: 'Bestandsumfrage' },
    });
    updateSurveyMock.mockResolvedValue({
      id: 'survey-1',
      title: { de: 'Bestandsumfrage aktualisiert' },
      status: 'ACTIVE',
      isAnonymous: false,
      resultVisibility: 'NONE',
      showResultsInApp: false,
      targetAreaIds: [],
      questions: [],
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-02T09:00:00.000Z',
    });

    let paused = false;
    const { result, rerender } = renderHook(
      () => {
        const methods = useForm<SurveyDetailFormValues>({
          defaultValues: {
            title: '',
            basis: {
              status: 'DRAFT',
              startAt: '',
              endAt: '',
              targetAreaIds: [],
            },
            content: {
              shortDescription: '',
              description: '',
              isAnonymous: false,
              showResultsInApp: false,
              resultVisibility: 'NONE',
              privacyNotice: '',
              transparencyNotice: '',
              questions: [],
            },
          },
        });

        return useSurveyEditorController({
          mode: 'edit',
          contentId: 'survey-1',
          methods,
          pt,
          navigateToCreatedDetail: navigateToContentList,
          actingPrincipalType: 'organization',
        });
      },
      {
        wrapper: ({ children }) => (
          <StudioTableQueryProvider scope={1} paused={paused}>
            {children}
          </StudioTableQueryProvider>
        ),
      }
    );

    await waitFor(() => {
      expect(result.current.loadedItem?.id).toBe('survey-1');
      expect(result.current.loadedItem?.results?.participationCount).toBe(4);
    });

    paused = true;
    rerender();
    let saving!: Promise<void>;
    await act(async () => {
      saving = result.current.submit();
    });
    expect(getSurveyMock).toHaveBeenCalledOnce();
    expect(updateSurveyMock).not.toHaveBeenCalled();

    paused = false;
    rerender();
    await act(async () => {
      await saving;
    });

    expect(updateSurveyMock).toHaveBeenCalledOnce();
    expect(updateSurveyMock.mock.calls[0]?.at(-1)).toBe('organization');
    expect(result.current.loadedItem).toMatchObject({
      id: 'survey-1',
      title: { de: 'Bestandsumfrage aktualisiert' },
      results: {
        surveyId: 'survey-1',
        participationCount: 4,
        submissionCount: 3,
        questions: [],
      },
    });
    expect(navigateToContentList).not.toHaveBeenCalled();
  });

  it.each(['added questions and options', 'renamed question'] as const)(
    'blocks a cached edit when the server has %s and preserves the draft',
    async (change) => {
      const option = { id: 'option-1', title: { de: 'Alt' }, position: 0, enablesFreeText: false };
      const question = {
        id: 'question-1',
        title: { de: 'Frage' },
        type: 'SINGLE_CHOICE',
        required: false,
        position: 0,
        options: [option],
      };
      const original = {
        id: 'survey-1',
        title: { de: 'Bestandsumfrage' },
        status: 'DRAFT',
        isAnonymous: false,
        resultVisibility: 'NONE',
        showResultsInApp: false,
        targetAreaIds: [],
        questions: [question],
      };
      const updated = {
        ...original,
        questions:
          change === 'renamed question'
            ? [{ ...question, title: { de: 'Remote umbenannt' } }]
            : [
                {
                  ...question,
                  options: [option, { ...option, id: 'option-new', title: { de: 'Neu' } }],
                },
                { ...question, id: 'question-new', title: { de: 'Neue Frage' } },
              ],
      };
      let finishRefresh!: (value: typeof updated) => void;
      const refresh = new Promise<typeof updated>((resolve) => {
        finishRefresh = resolve;
      });
      getSurveyMock
        .mockResolvedValueOnce(original)
        .mockReturnValueOnce(refresh)
        .mockResolvedValueOnce(updated);
      let current!: {
        methods: ReturnType<typeof useForm<SurveyDetailFormValues>>;
        controller: ReturnType<typeof useSurveyEditorController>;
      };
      function Editor() {
        const methods = useForm<SurveyDetailFormValues>({ defaultValues: createEmptyFormValues() });
        const controller = useSurveyEditorController({
          mode: 'edit',
          contentId: 'survey-1',
          methods,
          pt,
          navigateToCreatedDetail: async () => undefined,
          actingPrincipalType: 'user',
        });
        current = { methods, controller };
        return null;
      }
      const route = (show: boolean) => (
        <StudioTableQueryProvider scope={1}>{show ? <Editor /> : null}</StudioTableQueryProvider>
      );
      const view = render(route(true));
      await waitFor(() => expect(current.methods.getValues('title')).toBe('Bestandsumfrage'));
      view.rerender(route(false));
      view.rerender(route(true));
      act(() => current.methods.setValue('title', 'Lokale Änderung', { shouldDirty: true }));
      await waitFor(() => expect(getSurveyMock).toHaveBeenCalledTimes(2));
      await act(async () => current.controller.submit());
      expect(updateSurveyMock).not.toHaveBeenCalled();
      expect(current.controller.status).toEqual({ kind: 'error', text: 'messages.editConflict' });
      expect(current.methods.getValues('title')).toBe('Lokale Änderung');
      await act(async () => finishRefresh(updated));
      expect(current.methods.getValues('title')).toBe('Lokale Änderung');
    }
  );

  it('refreshes resource access without resetting local edits when the acting principal changes', async () => {
    getSurveyMock.mockResolvedValue({
      id: 'survey-1',
      title: { de: 'Bestandsumfrage' },
      status: 'DRAFT',
      isAnonymous: false,
      resultVisibility: 'NONE',
      showResultsInApp: false,
      targetAreaIds: [],
      questions: [],
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-01T08:00:00.000Z',
    });

    let methodsRef: ReturnType<typeof useForm<SurveyDetailFormValues>> | undefined;
    const { result, rerender } = renderHook(
      ({ actingPrincipalType }: { actingPrincipalType: 'user' | 'organization' }) => {
        const methods = useForm<SurveyDetailFormValues>({
          defaultValues: createEmptyFormValues(),
        });
        methodsRef = methods;

        return useSurveyEditorController({
          mode: 'edit',
          contentId: 'survey-1',
          methods,
          pt,
          navigateToCreatedDetail: vi.fn(async () => undefined),
          actingPrincipalType,
        });
      },
      { initialProps: { actingPrincipalType: 'user' as const } }
    );

    await waitFor(() => expect(result.current.loadedItem?.id).toBe('survey-1'));
    act(() => {
      methodsRef?.setValue('title', 'Lokale Änderung', { shouldDirty: true });
    });

    rerender({ actingPrincipalType: 'organization' });

    await waitFor(() => {
      expect(getSurveyMock).toHaveBeenCalledTimes(2);
      expect(result.current.loadedItem?.id).toBe('survey-1');
    });
    expect(methodsRef?.getValues('title')).toBe('Lokale Änderung');
  });

  it('creates surveys, reports success, and navigates back to the content list', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    createSurveyMock.mockResolvedValue({
      id: 'survey-created',
      title: { de: 'Neue Umfrage' },
      status: 'DRAFT',
      isAnonymous: false,
      resultVisibility: 'NONE',
      showResultsInApp: false,
      targetAreaIds: [],
      questions: [],
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      createdAt: '2026-07-02T09:00:00.000Z',
      updatedAt: '2026-07-02T09:00:00.000Z',
    });

    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: {
          ...createEmptyFormValues(),
          title: 'Neue Umfrage',
        },
      });

      return useSurveyEditorController({
        mode: 'create',
        methods,
        pt,
        navigateToCreatedDetail: navigateToContentList,
        actingPrincipalType: 'organization',
      });
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(createSurveyMock).toHaveBeenCalledOnce();
    expect(createSurveyMock.mock.calls[0]?.at(-1)).toBe('organization');
    expect(result.current.status).toBeNull();
    expect(result.current.saveStatus).toBe('saved');
    expect(result.current.loadedItem?.id).toBe('survey-created');
    expect(navigateToContentList).toHaveBeenCalledWith('survey-created');
  });

  it('resets save feedback when form validation rejects a survey submit', async () => {
    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: createEmptyFormValues(),
        resolver: async () => ({
          values: {},
          errors: { title: { type: 'required', message: 'required' } },
        }),
      });

      return useSurveyEditorController({
        mode: 'create',
        methods,
        pt,
        navigateToCreatedDetail: vi.fn(async () => undefined),
        actingPrincipalType: 'user',
      });
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(createSurveyMock).not.toHaveBeenCalled();
    expect(updateSurveyMock).not.toHaveBeenCalled();
    expect(result.current.saveStatus).toBe('idle');
  });

  it('consumes create-to-detail feedback once and clears it when the form becomes dirty', async () => {
    const onInitialSavedConsumed = vi.fn(async () => undefined);
    let methodsRef: ReturnType<typeof useForm<SurveyDetailFormValues>> | undefined;
    const { result, rerender } = renderHook(
      ({ initiallySaved }: { initiallySaved: boolean }) => {
        const methods = useForm<SurveyDetailFormValues>({
          defaultValues: createEmptyFormValues(),
        });
        methodsRef = methods;

        return useSurveyEditorController({
          mode: 'create',
          methods,
          pt,
          navigateToCreatedDetail: vi.fn(async () => undefined),
          initiallySaved,
          onInitialSavedConsumed,
          actingPrincipalType: 'user',
        });
      },
      { initialProps: { initiallySaved: true } }
    );

    await waitFor(() => {
      expect(result.current.saveStatus).toBe('saved');
      expect(onInitialSavedConsumed).toHaveBeenCalledOnce();
    });

    rerender({ initiallySaved: true });
    expect(onInitialSavedConsumed).toHaveBeenCalledOnce();

    act(() => {
      methodsRef?.setValue('title', 'Geänderte Umfrage', { shouldDirty: true });
    });
    await waitFor(() => expect(result.current.saveStatus).toBe('idle'));
  });

  it('does not apply a saved response after access is lost during session verification', async () => {
    const existing = {
      id: 'survey-1',
      title: { de: 'Bestandsumfrage' },
      status: 'DRAFT',
      isAnonymous: false,
      resultVisibility: 'NONE',
      showResultsInApp: false,
      targetAreaIds: [],
      questions: [],
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-01T08:00:00.000Z',
    };
    getSurveyMock.mockResolvedValue(existing);
    let finishSave!: (value: unknown) => void;
    updateSurveyMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      })
    );
    let scope: number | null = 1;
    let paused = false;
    const { result, rerender } = renderHook(
      () => {
        const methods = useForm<SurveyDetailFormValues>({ defaultValues: createEmptyFormValues() });
        const controller = useSurveyEditorController({
          mode: 'edit',
          contentId: 'survey-1',
          methods,
          pt,
          navigateToCreatedDetail: vi.fn(async () => undefined),
          actingPrincipalType: 'user',
        });
        return { methods, controller };
      },
      {
        wrapper: ({ children }) => (
          <StudioTableQueryProvider scope={scope} paused={paused}>
            {children}
          </StudioTableQueryProvider>
        ),
      }
    );
    await waitFor(() => expect(result.current.controller.loadedItem?.id).toBe('survey-1'));
    let saving!: Promise<void>;
    await act(async () => {
      saving = result.current.controller.submit();
    });
    await waitFor(() => expect(updateSurveyMock).toHaveBeenCalledOnce());

    paused = true;
    rerender();
    await act(async () => finishSave({ ...existing, title: { de: 'Alte Speicherantwort' } }));
    expect(result.current.controller.saveStatus).toBe('saving');
    scope = null;
    paused = false;
    rerender();
    await act(async () => {
      await saving;
    });

    expect(result.current.controller.loadedItem).toBeNull();
    expect(result.current.controller.saveStatus).toBe('idle');
    expect(result.current.methods.getValues('title')).toBe('');
  });

  it('returns failed edit saves to idle and uses the edit error fallback', async () => {
    getSurveyMock.mockResolvedValue({
      id: 'survey-1',
      title: { de: 'Bestandsumfrage' },
      status: 'DRAFT',
      isAnonymous: false,
      resultVisibility: 'NONE',
      showResultsInApp: false,
      targetAreaIds: [],
      questions: [],
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-01T08:00:00.000Z',
    });
    updateSurveyMock.mockRejectedValue({});

    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: createEmptyFormValues(),
      });
      return useSurveyEditorController({
        mode: 'edit',
        contentId: 'survey-1',
        methods,
        pt,
        navigateToCreatedDetail: vi.fn(async () => undefined),
        actingPrincipalType: 'user',
      });
    });

    await waitFor(() => expect(result.current.loadedItem?.id).toBe('survey-1'));
    await act(async () => {
      await result.current.submit();
    });

    expect(result.current.saveStatus).toBe('idle');
    expect(result.current.status).toEqual({
      kind: 'error',
      text: 'Umfrage konnte nicht gespeichert werden.',
    });
  });

  it('surfaces the translated load fallback when loading an existing survey fails without a message', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    getSurveyMock.mockRejectedValue({});

    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: createEmptyFormValues(),
      });

      return useSurveyEditorController({
        mode: 'edit',
        contentId: 'survey-1',
        methods,
        pt,
        navigateToCreatedDetail: navigateToContentList,
        actingPrincipalType: 'user',
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.status).toEqual({
        kind: 'error',
        text: 'Umfrage konnte nicht geladen werden.',
      });
    });
  });

  it('blocks edit submits until the existing survey has loaded successfully', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    getSurveyMock.mockRejectedValue({});

    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: {
          ...createEmptyFormValues(),
          title: 'Lokale Änderungen',
        },
      });

      return useSurveyEditorController({
        mode: 'edit',
        contentId: 'survey-1',
        methods,
        pt,
        navigateToCreatedDetail: navigateToContentList,
        actingPrincipalType: 'user',
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.loadedItem).toBeNull();
      expect(result.current.status).toEqual({
        kind: 'error',
        text: 'Umfrage konnte nicht geladen werden.',
      });
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(updateSurveyMock).not.toHaveBeenCalled();
    expect(result.current.status).toEqual({
      kind: 'error',
      text: 'Umfrage konnte nicht geladen werden.',
    });
    expect(navigateToContentList).not.toHaveBeenCalled();
  });

  it('clears stale loaded survey state when loading another survey fails', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    getSurveyMock
      .mockResolvedValueOnce({
        id: 'survey-1',
        contentType: 'surveys.survey',
        title: { de: 'Erste Umfrage' },
        status: 'ACTIVE',
        isAnonymous: false,
        resultVisibility: 'NONE',
        showResultsInApp: false,
        targetAreaIds: ['district-1'],
        questions: [],
        questionCount: 0,
        participationCount: 0,
        submissionCount: 0,
        createdAt: '2026-07-01T08:00:00.000Z',
        updatedAt: '2026-07-01T09:00:00.000Z',
      })
      .mockRejectedValueOnce({});

    let methodsRef: ReturnType<typeof useForm<SurveyDetailFormValues>> | undefined;
    const { result, rerender } = renderHook(
      ({ contentId }: { contentId: string }) => {
        const methods = useForm<SurveyDetailFormValues>({
          defaultValues: createEmptyFormValues(),
        });
        methodsRef = methods;

        return useSurveyEditorController({
          mode: 'edit',
          contentId,
          methods,
          pt,
          navigateToCreatedDetail: navigateToContentList,
          actingPrincipalType: 'user',
        });
      },
      {
        initialProps: { contentId: 'survey-1' },
      }
    );

    await waitFor(() => {
      expect(result.current.loadedItem?.id).toBe('survey-1');
    });

    rerender({ contentId: 'survey-2' });

    await waitFor(() => {
      expect(result.current.loadedItem).toBeNull();
      expect(result.current.status).toEqual({
        kind: 'error',
        text: 'Umfrage konnte nicht geladen werden.',
      });
    });

    expect(methodsRef?.getValues()).toEqual(createEmptyFormValues());
  });

  it('surfaces the translated create fallback when create fails without an error message', async () => {
    const navigateToContentList = vi.fn(async () => undefined);
    createSurveyMock.mockRejectedValue({});

    const { result } = renderHook(() => {
      const methods = useForm<SurveyDetailFormValues>({
        defaultValues: {
          ...createEmptyFormValues(),
          title: 'Neue Umfrage',
        },
      });

      return useSurveyEditorController({
        mode: 'create',
        methods,
        pt,
        navigateToCreatedDetail: navigateToContentList,
        actingPrincipalType: 'user',
      });
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(result.current.status).toEqual({
      kind: 'error',
      text: 'Umfrage konnte nicht angelegt werden.',
    });
    expect(navigateToContentList).not.toHaveBeenCalled();
  });
});

function createEmptyFormValues(): SurveyDetailFormValues {
  return {
    title: '',
    basis: {
      status: 'DRAFT',
      startAt: '',
      endAt: '',
      targetAreaIds: [],
    },
    content: {
      shortDescription: '',
      description: '',
      isAnonymous: false,
      showResultsInApp: false,
      resultVisibility: 'NONE',
      privacyNotice: '',
      transparencyNotice: '',
      questions: [],
    },
  };
}
