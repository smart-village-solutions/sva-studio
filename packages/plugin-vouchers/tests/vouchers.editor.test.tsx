import React from 'react';
import { StudioEditorLeaveGuardProvider } from '@sva/studio-ui-react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MainserverApiError,
  publishSessionAccessSnapshot,
  registerPluginTranslationResolver,
} from '@sva/plugin-sdk';
import { pluginVouchersTranslations } from '../src/plugin.translations.js';
const state = vi.hoisted(() => ({
  mediaSave: vi.fn(),
  updateAsset: vi.fn(),
  assets: vi.fn(),
  asset: vi.fn(),
  delivery: vi.fn(),
  history: vi.fn(),
  get: vi.fn(),
  locations: vi.fn(),
  prepare: vi.fn(),
  commit: vi.fn(),
  reconcile: vi.fn(),
  visibility: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock('@sva/plugin-sdk', async (load) => ({
  ...(await load<typeof import('@sva/plugin-sdk')>()),
  fetchIamContentHistory: state.history,
}));
vi.mock('@sva/plugin-sdk/content-media', async (load) => {
  const actual = await load<typeof import('@sva/plugin-sdk/content-media')>();
  return {
    ...actual,
    saveContentWithHostMediaReferences: state.mediaSave,
    listHostMediaAssets: state.assets,
    contentMediaPickerLibrary: {
      ...actual.contentMediaPickerLibrary,
      getAsset: state.asset,
      getDelivery: state.delivery,
      updateAsset: state.updateAsset,
    },
  };
});
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => state.navigate,
  useParams: () => ({}),
  Link: ({
    children,
    to,
    params,
    search,
  }: {
    children: React.ReactNode;
    to: string;
    params?: { id: string };
    search?: Record<string, string>;
  }) => {
    const path = params ? to.replace('$id', encodeURIComponent(params.id)) : to;
    return <a href={`${path}${search ? `?${new URLSearchParams(search)}` : ''}`}>{children}</a>;
  },
}));
vi.mock('../src/vouchers.api.js', () => ({
  getVoucher: state.get,
  prepareVoucher: state.prepare,
  commitVoucher: state.commit,
  reconcileVoucher: state.reconcile,
  changeVoucherVisibility: state.visibility,
  listVoucherCategories: async () => ({
    data: [
      { id: 'cat', name: 'Kultur' },
      { id: 'cat-2', name: 'Freizeit' },
      { id: 'cat-3', name: 'Bildung' },
      { id: 'cat-4', name: 'Sport' },
      { id: 'cat-5', name: 'Umwelt' },
      { id: 'cat-6', name: 'Verwaltung' },
    ],
  }),
  listVoucherLocations: state.locations,
}));
import { VoucherEditor } from '../src/vouchers.editor.js';
const labels = pluginVouchersTranslations.de.vouchers;
const record = {
  id: '2',
  title: 'Eintritt',
  teaser: '',
  visible: false,
  contentFingerprint: 'c'.repeat(64),
  payload: { id: 'uuid' },
  pointOfInterest: { id: '1', name: 'Ort' },
  dataProvider: { id: 'provider' },
  quota: { maxQuantity: 100, availableQuantity: 63, maxPerPerson: 2, frequency: 'monthly' },
  discountType: {
    originalPrice: null,
    discountedPrice: null,
    discountPercentage: 20,
    discountAmount: null,
  },
  contentBlocks: [{ body: '' }],
  dates: [],
  categories: [],
  mediaContents: [],
};
const preparation = {
  preparationId: '40000000-0000-4000-8000-000000000001',
  payloadHash: 'a'.repeat(64),
  voucherIdentity: 'uuid',
  preparationFingerprint: 'b'.repeat(64),
  requiresReset: true,
  poiId: '1',
  poiName: 'Ort',
  affected: [
    { id: '2', title: 'Eintritt' },
    { id: '3', title: 'Zweiter Gutschein' },
  ],
};
beforeEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.clearAllMocks();
  registerPluginTranslationResolver((key, vars) => {
    let value: unknown = pluginVouchersTranslations.de;
    for (const part of key.split('.'))
      value =
        value && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined;
    let text = typeof value === 'string' ? value : key;
    for (const [key, val] of Object.entries(vars ?? {}))
      text = text.replaceAll(`{{${key}}}`, String(val));
    return text;
  });
  publishSessionAccessSnapshot({
    isResolved: true,
    assignedModules: ['vouchers'],
    roles: [],
    permissionActions: ['vouchers.read', 'vouchers.create', 'vouchers.update', 'vouchers.publish'],
    unscopedPermissionActions: [
      'vouchers.read',
      'vouchers.create',
      'vouchers.update',
      'vouchers.publish',
    ],
  });
  state.locations.mockReset().mockResolvedValue({
    data: [{ id: '1', name: 'Ort' }],
    pagination: { hasNextPage: false },
  });
  state.get.mockResolvedValue({
    data: record,
    meta: { access: { 'vouchers.read': true, 'vouchers.update': true, 'vouchers.publish': true } },
    fetchedAt: '2026-10-24T12:00:00Z',
  });
  state.prepare.mockResolvedValue({ data: preparation });
  state.commit.mockResolvedValue({
    data: { ...record, id: '20', title: 'Neu' },
    meta: { reset: true },
  });
  state.reconcile.mockResolvedValue({ data: { ...record, id: '20', title: 'Neu' } });
  state.navigate.mockResolvedValue(undefined);
});
const edit = async () => {
  render(<VoucherEditor id="2" />);
  const title = await screen.findByLabelText(labels.fields.title);
  fireEvent.change(title, { target: { value: 'Neu' } });
};
describe('voucher editor', () => {
  it('only warns about edits after loading the saved voucher', async () => {
    const checks = new Set<() => boolean>();
    render(
      <StudioEditorLeaveGuardProvider
        register={(check) => {
          checks.add(check);
          return () => {
            checks.delete(check);
          };
        }}
      >
        <VoucherEditor id="2" />
      </StudioEditorLeaveGuardProvider>
    );
    const isDirty = () => [...checks].some((check) => check());
    expect(isDirty()).toBe(false);
    const title = await screen.findByLabelText(labels.fields.title);
    expect(isDirty()).toBe(false);
    fireEvent.change(title, { target: { value: 'Neu' } });
    expect(isDirty()).toBe(true);
  });
  it('opens, searches and changes multiple categories while retaining existing assignments', async () => {
    state.get.mockResolvedValue({
      data: { ...record, categories: [{ name: 'Bestandskategorie' }] },
      meta: { access: { 'vouchers.read': true, 'vouchers.update': true } },
      fetchedAt: '2026-10-24T12:00:00Z',
    });
    await edit();
    const trigger = screen.getByLabelText(labels.fields.categories);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const search = screen.getByRole('textbox', { name: 'Kategorien suchen' });
    fireEvent.change(search, { target: { value: 'kult' } });
    expect(screen.queryByRole('checkbox', { name: 'Freizeit' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Kultur' }));
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Freizeit' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Kultur' }));
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await waitFor(() => expect(state.prepare).toHaveBeenCalledOnce());
    expect(state.prepare.mock.calls[0][0]).toMatchObject({
      categories: [{ name: 'Bestandskategorie' }, { name: 'Freizeit' }],
    });
  });
  it('explains ownership at the assigned location before the voucher fields', async () => {
    await edit();
    const hint = screen.getByText(labels.help.owner);
    const link = within(hint).getByRole('link', {
      name: labels.actions.openLocation.replace('{{name}}', 'Ort'),
    });
    expect(link.getAttribute('href')).toBe('/admin/poi/1');
    expect(
      hint.compareDocumentPosition(screen.getByLabelText(labels.fields.title)) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
  it('asks for a location check when the voucher has no linked place', async () => {
    state.get.mockResolvedValueOnce({
      data: { ...record, pointOfInterest: null },
      meta: { access: { 'vouchers.read': true } },
      fetchedAt: '2026-10-24T12:00:00Z',
    });
    render(<VoucherEditor id="2" />);
    const hint = await screen.findByText(labels.help.missingOwnerLocation);
    expect(within(hint).queryByRole('link')).toBeNull();
  });
  it('links back to the canonical voucher content list', async () => {
    await edit();
    expect(screen.getByRole('link', { name: labels.actions.back }).getAttribute('href')).toBe(
      '/admin/content?type=vouchers.voucher'
    );
  });
  it('shows actual usage and waits for explicit sibling reset confirmation', async () => {
    await edit();
    expect(screen.getByText('37 von 100 eingelöst')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await screen.findByRole('alertdialog');
    expect(screen.getByText('Zweiter Gutschein')).toBeDefined();
    expect(state.commit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: labels.actions.cancel }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe('Neu');
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await screen.findByRole('alertdialog');
    fireEvent.click(screen.getByRole('button', { name: labels.actions.confirm }));
    await waitFor(() => expect(state.commit).toHaveBeenCalledOnce());
    await waitFor(() => expect(sessionStorage.getItem('voucher-pending:user:2')).toBeNull());
    expect(state.navigate).toHaveBeenCalledWith({
      to: '/admin/vouchers/$id',
      params: { id: '20' },
    });
  });

  it('closes the reset dialog and blocks another save after an uncertain outcome', async () => {
    state.commit.mockRejectedValueOnce(new Error('timeout'));
    await edit();
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await screen.findByRole('alertdialog');
    fireEvent.click(screen.getByRole('button', { name: labels.actions.confirm }));
    await screen.findByRole('button', { name: labels.actions.reconcile });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(state.commit).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem('voucher-pending:user:2')).toContain(preparation.preparationId);
  });
  it('offers reconciliation without an empty editor when the previous ID no longer loads', async () => {
    sessionStorage.setItem(
      'voucher-pending:user:2',
      JSON.stringify({
        preparationId: preparation.preparationId,
        payloadHash: preparation.payloadHash,
      })
    );
    state.get.mockRejectedValue(new Error('old_id_deleted'));
    render(<VoucherEditor id="2" />);
    const reconcile = await screen.findByRole<HTMLButtonElement>('button', {
      name: labels.actions.reconcile,
    });
    await waitFor(() => expect(reconcile.disabled).toBe(false));
    expect(screen.queryByLabelText(labels.fields.title)).toBeNull();
    fireEvent.click(reconcile);
    await waitFor(() => expect(state.reconcile).toHaveBeenCalledOnce());
    await waitFor(() => expect(state.navigate).toHaveBeenCalled());
    expect(state.get).toHaveBeenCalledWith('2', 'user');
    expect(state.commit).not.toHaveBeenCalled();
  });

  it('loads saved voucher values while a previous write remains unresolved', async () => {
    sessionStorage.setItem(
      'voucher-pending:user:2',
      JSON.stringify({
        preparationId: preparation.preparationId,
        payloadHash: preparation.payloadHash,
      })
    );
    render(<VoucherEditor id="2" />);
    const title = await screen.findByLabelText<HTMLInputElement>(labels.fields.title);
    expect(title.value).toBe(record.title);
    expect(title.closest('fieldset')?.disabled).toBe(true);
    expect(screen.getByRole('button', { name: labels.actions.reconcile })).toBeDefined();
    expect(state.commit).not.toHaveBeenCalled();
  });
});

describe('editorial workflows', () => {
  it('creates a hidden priced voucher with dates and image metadata in the onepager', async () => {
    state.prepare.mockResolvedValue({ data: { ...preparation, requiresReset: false } });
    render(<VoucherEditor />);
    const change = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } });
    fireEvent.click(await screen.findByRole('button', { name: labels.fields.location }));
    fireEvent.click(await screen.findByRole('option', { name: 'Ort' }));
    change(labels.fields.title, 'Familienkarte');
    change(labels.fields.teaser, 'Gemeinsam entdecken');
    change(labels.fields.discountMode, 'price');
    change(labels.fields.originalPrice, '20,50');
    change(labels.fields.discountValue, '15,25');
    change(labels.fields.frequency, 'monthly');
    change(labels.fields.maxQuantity, '100');
    change(labels.fields.maxPerPerson, '3');
    change(labels.fields.dateStart, '2026-11-01');
    change(labels.fields.dateEnd, '2026-11-30');
    fireEvent.click(screen.getByRole('button', { name: labels.media.add }));
    change(labels.media.url, 'https://example.org/image.jpg');
    change(labels.messages.mediaPickerAltText, 'Eine Familie');
    change(labels.media.caption, 'Familientag');
    change(labels.media.copyright, 'Museum');
    fireEvent.click(screen.getByRole('button', { name: labels.actions.saveHidden }));
    await waitFor(() => expect(state.commit).toHaveBeenCalledOnce());
    expect(state.prepare.mock.calls[0][0]).toMatchObject({
      title: 'Familienkarte',
      teaser: 'Gemeinsam entdecken',
      visible: false,
      pointOfInterestIds: ['1'],
      frequency: 'monthly',
      maxQuantity: 100,
      maxPerPerson: 3,
      discountMode: 'price',
      originalPrice: 20.5,
      discountValue: 15.25,
      dateStart: '2026-11-01',
      dateEnd: '2026-11-30',
      mediaContents: [
        {
          sourceUrl: { url: 'https://example.org/image.jpg', description: 'Eine Familie' },
          captionText: 'Familientag',
          copyright: 'Museum',
        },
      ],
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
  it('refreshes actual usage while preserving an unsaved draft and its original version', async () => {
    await edit();
    state.get.mockResolvedValue({
      data: {
        ...record,
        title: 'Extern geändert',
        contentFingerprint: 'd'.repeat(64),
        quota: { ...record.quota, availableQuantity: 60 },
      },
      meta: {
        access: { 'vouchers.read': true, 'vouchers.update': true, 'vouchers.publish': true },
      },
      fetchedAt: '2026-10-24T13:00:00Z',
    });
    fireEvent.click(screen.getByRole('button', { name: labels.actions.refresh }));
    await screen.findByText('40 von 100 eingelöst');
    expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe('Neu');
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await waitFor(() => expect(state.prepare).toHaveBeenCalledOnce());
    expect(state.prepare.mock.calls[0][3]).toBe(record.contentFingerprint);
  });
  it('changes visibility separately without preparing a destructive content write', async () => {
    state.visibility.mockResolvedValue({ data: { ...record, visible: true } });
    render(<VoucherEditor id="2" />);
    fireEvent.click(await screen.findByRole('button', { name: labels.actions.show }));
    await screen.findByRole('button', { name: labels.actions.hide });
    expect(state.visibility).toHaveBeenCalledWith('2', true, 'user');
    expect(state.prepare).not.toHaveBeenCalled();
    expect(state.commit).not.toHaveBeenCalled();
  });
});

describe('shared editorial controls', () => {
  it('selects a public library image and detaches its reference when the URL is replaced', async () => {
    publishSessionAccessSnapshot({
      isResolved: true,
      assignedModules: ['vouchers'],
      roles: [],
      permissionActions: [
        'vouchers.read',
        'vouchers.update',
        'media.read',
        'media.reference.manage',
      ],
      unscopedPermissionActions: ['vouchers.read', 'vouchers.update'],
    });
    const asset = {
      id: '10000000-0000-4000-8000-000000000001',
      storageKey: 'media/museum.jpg',
      fileName: 'museum.jpg',
      mimeType: 'image/jpeg',
      visibility: 'public',
      uploadStatus: 'processed',
      processingStatus: 'ready',
      metadata: {
        title: 'Museum',
        altText: 'Eingang',
        description: 'Das Museum',
        copyright: 'Stadt',
        tags: [],
      },
      previewUrl: 'https://example.org/preview.jpg',
    };
    state.assets.mockResolvedValue([asset]);
    state.asset.mockResolvedValue(asset);
    state.delivery.mockResolvedValue({
      isPublicUrl: true,
      deliveryUrl: 'https://example.org/museum.jpg',
    });
    render(<VoucherEditor id="2" />);
    fireEvent.click(await screen.findByRole('button', { name: labels.media.add }));
    fireEvent.click(screen.getByRole('button', { name: labels.messages.mediaPickerLibraryAction }));
    await screen.findByText('Museum');
    const selection =
      screen.getByText('Museum').closest('article') ?? screen.getByText('Museum').parentElement;
    expect(selection).not.toBeNull();
    const buttons = selection?.querySelectorAll('button');
    fireEvent.click(buttons![buttons!.length - 1]);
    fireEvent.change(await screen.findByLabelText(labels.messages.mediaPickerAltText), {
      target: { value: 'Gutschein-Eingang' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: labels.messages.mediaPickerUseMedia })
    );
    await waitFor(() =>
      expect((screen.getByLabelText(labels.media.url) as HTMLInputElement).value).toBe(
        'https://example.org/museum.jpg'
      )
    );
    expect(
      (screen.getByLabelText(labels.messages.mediaPickerAltText) as HTMLInputElement).value
    ).toBe('Gutschein-Eingang');
    fireEvent.change(screen.getByLabelText(labels.media.url), {
      target: { value: 'https://example.org/manual.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await waitFor(() => expect(state.prepare).toHaveBeenCalledOnce());
    expect(state.prepare.mock.calls[0][0].mediaContents[0].hostMediaAssetId).toBeUndefined();
  });
  it.each([
    'saved',
    'reset required',
    'preparation unavailable',
    'commit rejected',
    'commit unknown',
  ] as const)('keeps a local image staged until save and handles the outcome %s', async (outcome) => {
    publishSessionAccessSnapshot({
      isResolved: true,
      assignedModules: ['vouchers'],
      roles: [],
      permissionActions: [
        'vouchers.read',
        'vouchers.update',
        'media.read',
        'media.reference.manage',
        'media.create',
        'media.update',
      ],
      unscopedPermissionActions: ['vouchers.read', 'vouchers.update'],
    });
    const operationId = preparation.preparationId;
    const assetId = '40000000-0000-4000-8000-000000000005';
    state.assets.mockResolvedValue([]);
    if (outcome === 'preparation unavailable') {
      state.prepare.mockRejectedValueOnce('unavailable');
    } else {
      state.prepare.mockResolvedValueOnce({
        data: { ...preparation, requiresReset: outcome === 'reset required' },
      });
    }
    if (outcome === 'commit rejected') {
      state.commit.mockRejectedValueOnce(
        Object.assign(new MainserverApiError('voucher_content_conflict'), { mutationOutcome: 'not_applied' })
      );
    } else if (outcome === 'commit unknown') {
      state.commit.mockRejectedValueOnce(new Error('connection_lost'));
    }
    state.mediaSave.mockImplementationOnce(async (input) => ({
      status: 'complete',
      saved: await input.saveContent(
        [
          {
            draftId: input.drafts[0].draftId,
            assetId,
            persistentUrl: 'https://example.org/uploaded.jpg',
          },
        ],
        { operationId }
      ),
    }));
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:voucher-local-save');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    render(<VoucherEditor id="2" />);
    fireEvent.click(await screen.findByRole('button', { name: labels.media.add }));
    const file = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByTestId('media-upload-input'), { target: { files: [file] } });
    fireEvent.change(await screen.findByLabelText(labels.messages.mediaPickerAltText), {
      target: { value: 'Gutscheinbild' },
    });
    fireEvent.click(screen.getByRole('button', { name: labels.messages.mediaPickerUseMedia }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(state.mediaSave).not.toHaveBeenCalled();
    expect(state.prepare).not.toHaveBeenCalled();
    expect(revokeUrl).not.toHaveBeenCalledWith('blob:voucher-local-save');

    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    if (outcome !== 'saved') {
      const messages = {
        'reset required': labels.errors.voucher_confirmation_required,
        'preparation unavailable': labels.messages.mediaUploadError,
        'commit rejected': labels.errors.voucher_content_conflict,
        'commit unknown': labels.messages.unknown,
      };
      await screen.findAllByText(messages[outcome]);
      const commitAttempted = outcome === 'commit rejected' || outcome === 'commit unknown';
      expect(state.commit).toHaveBeenCalledTimes(commitAttempted ? 1 : 0);
      expect(state.navigate).not.toHaveBeenCalled();
      const pending = sessionStorage.getItem('voucher-pending:user:2');
      if (outcome === 'commit unknown') {
        expect(screen.getByRole('button', { name: labels.actions.reconcile })).toBeDefined();
        expect(JSON.parse(pending ?? 'null')).toEqual({
          preparationId: operationId,
          payloadHash: preparation.payloadHash,
        });
      } else {
        expect(pending).toBeNull();
        expect(revokeUrl).not.toHaveBeenCalledWith('blob:voucher-local-save');
      }
      createUrl.mockRestore();
      revokeUrl.mockRestore();
      return;
    }
    await waitFor(() => expect(state.commit).toHaveBeenCalledOnce());
    expect(state.mediaSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        drafts: [
          expect.objectContaining({
            file,
            metadata: expect.objectContaining({ altText: 'Gutscheinbild' }),
          }),
        ],
      })
    );
    expect(state.commit).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaContents: [
          {
            contentType: 'image',
            hostMediaAssetId: assetId,
            sourceUrl: { url: 'https://example.org/uploaded.jpg', description: 'Gutscheinbild' },
            captionText: '',
            copyright: '',
          },
        ],
      }),
      '2',
      expect.objectContaining({ preparationId: operationId }),
      'user',
      operationId
    );
    await waitFor(() => expect(revokeUrl).toHaveBeenCalledWith('blob:voucher-local-save'));
    createUrl.mockRestore();
    revokeUrl.mockRestore();
  });

  it('preserves explicit manual HTTP images when preparing a voucher update', async () => {
    await edit();
    fireEvent.click(screen.getByRole('button', { name: labels.media.add }));
    fireEvent.change(screen.getByLabelText(labels.media.url), {
      target: { value: 'http://example.org/legacy.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await waitFor(() => expect(state.prepare).toHaveBeenCalledOnce());
    expect(state.prepare.mock.calls[0][0].mediaContents[0].sourceUrl.url).toBe(
      'http://example.org/legacy.jpg'
    );
  });

  it('blocks an invalid manual media URL before preparing the voucher', async () => {
    await edit();
    fireEvent.click(screen.getByRole('button', { name: labels.media.add }));
    const url = screen.getByLabelText(labels.media.url);
    fireEvent.change(url, { target: { value: 'ftp://invalid.example/image.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    expect(state.prepare).not.toHaveBeenCalled();
    expect(url.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(url);
  });

  it('adds a manual image from the picker instead of only closing it', async () => {
    publishSessionAccessSnapshot({
      isResolved: true,
      assignedModules: ['vouchers'],
      roles: [],
      permissionActions: [
        'vouchers.read',
        'vouchers.update',
        'media.read',
        'media.reference.manage',
      ],
      unscopedPermissionActions: ['vouchers.read', 'vouchers.update'],
    });
    state.assets.mockResolvedValue([]);
    render(<VoucherEditor id="2" />);
    fireEvent.click(await screen.findByRole('button', { name: labels.media.add }));
    fireEvent.click(screen.getByRole('button', { name: labels.messages.mediaPickerLibraryAction }));
    fireEvent.click(
      await screen.findByRole('button', { name: labels.messages.mediaPickerLinkAction })
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'media.picker.url' }), {
      target: { value: 'https://example.test/image.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'media.picker.useMedia' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((screen.getByLabelText(labels.media.url) as HTMLInputElement).value).toBe(
      'https://example.test/image.jpg'
    );
  });
  it('reorders images with their metadata and host references intact', async () => {
    state.get.mockResolvedValue({
      data: {
        ...record,
        mediaContents: [
          {
            contentType: 'image',
            hostMediaAssetId: 'asset-1',
            sourceUrl: { url: 'https://example.org/one.jpg', description: 'Eins' },
            captionText: 'Erstes',
            copyright: 'A',
          },
          {
            contentType: 'image',
            hostMediaAssetId: 'asset-2',
            sourceUrl: { url: 'https://example.org/two.jpg', description: 'Zwei' },
            captionText: 'Zweites',
            copyright: 'B',
          },
        ],
      },
      meta: { access: { 'vouchers.update': true } },
    });
    render(<VoucherEditor id="2" />);
    fireEvent.click(
      (await screen.findAllByRole('button', { name: labels.messages.mediaMoveDown }))[0]
    );
    const urls = screen.getAllByLabelText(labels.media.url) as HTMLInputElement[];
    expect(urls.map((input) => input.value)).toEqual([
      'https://example.org/two.jpg',
      'https://example.org/one.jpg',
    ]);
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await waitFor(() => expect(state.prepare).toHaveBeenCalledOnce());
    expect(state.prepare.mock.calls[0][0].mediaContents).toEqual([
      expect.objectContaining({
        hostMediaAssetId: 'asset-2',
        captionText: 'Zweites',
        copyright: 'B',
        sourceUrl: { url: 'https://example.org/two.jpg', description: 'Zwei' },
      }),
      expect.objectContaining({
        hostMediaAssetId: 'asset-1',
        captionText: 'Erstes',
        copyright: 'A',
        sourceUrl: { url: 'https://example.org/one.jpg', description: 'Eins' },
      }),
    ]);
  });
  it('loads declared history only after expanding it and reports a failed read', async () => {
    state.history.mockRejectedValue(new Error('unavailable'));
    render(<VoucherEditor id="2" />);
    await screen.findByLabelText(labels.fields.title);
    expect(state.history).not.toHaveBeenCalled();
    const summary = screen.getByText(labels.history.title);
    const details = summary.closest('details')!;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    await screen.findByText(labels.history.errors.load);
    expect(state.history).toHaveBeenCalledWith('2', {
      contentType: 'vouchers.voucher',
      signal: expect.any(AbortSignal),
    });
  });
});

describe('safe editorial failure states', () => {
  it('requires an explicit choice for a mixed legacy discount and keeps both current values visible', async () => {
    state.get.mockResolvedValue({
      data: { ...record, discountType: { ...record.discountType, discountAmount: 5 } },
      meta: { access: { 'vouchers.update': true } },
      fetchedAt: '2026-10-24T12:00:00Z',
    });
    await edit();
    expect(screen.getByText(labels.help.mixedDiscount)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    expect(state.prepare).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(labels.fields.discountMode, { exact: false }), {
      target: { value: 'amount' },
    });
    fireEvent.change(screen.getByLabelText(labels.fields.discountValue, { exact: false }), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await waitFor(() => expect(state.prepare).toHaveBeenCalledOnce());
    expect(state.prepare.mock.calls[0][0]).toMatchObject({
      discountMode: 'amount',
      discountValue: 5,
    });
  });
  it('retains the draft on an editing conflict without sending a write', async () => {
    state.prepare.mockRejectedValue(new MainserverApiError('voucher_content_conflict', 'Conflict'));
    await edit();
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await screen.findByText(labels.errors.voucher_content_conflict);
    expect(state.commit).not.toHaveBeenCalled();
    expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe('Neu');
  });
  it('keeps a clean form synchronized with a refreshed server version and prevents a no-op save', async () => {
    render(<VoucherEditor id="2" />);
    await screen.findByLabelText(labels.fields.title);
    expect(
      (screen.getByRole('button', { name: labels.actions.update }) as HTMLButtonElement).disabled
    ).toBe(true);
    state.get.mockResolvedValue({
      data: { ...record, title: 'Aktueller Titel' },
      meta: { access: { 'vouchers.update': true } },
      fetchedAt: '2026-10-24T13:00:00Z',
    });
    fireEvent.click(screen.getByRole('button', { name: labels.actions.refresh }));
    await waitFor(() =>
      expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe(
        'Aktueller Titel'
      )
    );
    expect(
      (screen.getByRole('button', { name: labels.actions.update }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
  it('reports a failed library read without changing the current media', async () => {
    publishSessionAccessSnapshot({
      isResolved: true,
      assignedModules: ['vouchers'],
      roles: [],
      permissionActions: [
        'vouchers.read',
        'vouchers.update',
        'media.read',
        'media.reference.manage',
      ],
      unscopedPermissionActions: ['vouchers.read', 'vouchers.update'],
    });
    state.assets.mockRejectedValue(new Error('unavailable'));
    render(<VoucherEditor id="2" />);
    fireEvent.click(await screen.findByRole('button', { name: labels.media.add }));
    fireEvent.click(screen.getByRole('button', { name: labels.messages.mediaPickerLibraryAction }));
    await screen.findByText(labels.messages.mediaPickerLoadError);
    expect(state.prepare).not.toHaveBeenCalled();
  });
});

it('fails a confirmed write conflict safely and allows correction without a pending recovery marker', async () => {
  state.commit.mockRejectedValue(new MainserverApiError('voucher_content_conflict'));
  await edit();
  fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
  await screen.findByRole('alertdialog');
  fireEvent.click(screen.getByRole('button', { name: labels.actions.confirm }));
  await screen.findByText(labels.errors.voucher_content_conflict);
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(sessionStorage.getItem('voucher-pending:user:2')).toBeNull();
  expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe('Neu');
});
it.each([
  'voucher_media_unavailable',
  'voucher_ownership_conflict',
  'voucher_snapshot_incomplete',
  'voucher_poi_provider_unsupported',
  'voucher_inactive_categories',
  'voucher_dependents_unsupported',
  'voucher_identity_conflict',
] as const)(
  'allows correction after the pre-write rejection %s, including after reload',
  async (code) => {
    state.commit.mockRejectedValue(new MainserverApiError(code));
    await edit();
    fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
    await screen.findByRole('alertdialog');
    fireEvent.click(screen.getByRole('button', { name: labels.actions.confirm }));
    await screen.findByText(labels.errors[code]);
    expect(sessionStorage.getItem('voucher-pending:user:2')).toBeNull();
    expect(screen.queryByRole('button', { name: labels.actions.reconcile })).toBeNull();
    fireEvent.change(screen.getByLabelText(labels.fields.title), {
      target: { value: 'Korrigiert' },
    });
    expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe(
      'Korrigiert'
    );
    cleanup();
    render(<VoucherEditor id="2" />);
    await waitFor(() =>
      expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe(
        'Eintritt'
      )
    );
  }
);
it('shows a successful save link when navigation fails and prevents duplicate creation', async () => {
  state.navigate.mockRejectedValue(new Error('navigation_failed'));
  await edit();
  fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
  await screen.findByRole('alertdialog');
  fireEvent.click(screen.getByRole('button', { name: labels.actions.confirm }));
  await screen.findByText(labels.messages.savedNavigation);
  expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).disabled).toBe(false);
  expect(screen.getByLabelText(labels.fields.title).closest('fieldset')?.disabled).toBe(true);
  expect(screen.getByRole('link', { name: labels.actions.edit })).toBeDefined();
  expect(state.commit).toHaveBeenCalledOnce();
});
it('uses resource read rights to present usage while preventing content edits', async () => {
  publishSessionAccessSnapshot({
    isResolved: true,
    assignedModules: ['vouchers'],
    roles: [],
    permissionActions: ['vouchers.read'],
    unscopedPermissionActions: ['vouchers.read'],
  });
  state.get.mockResolvedValue({
    data: record,
    meta: { access: { 'vouchers.read': true } },
    fetchedAt: '2026-10-24T12:00:00Z',
  });
  render(<VoucherEditor id="2" />);
  await screen.findByText('37 von 100 eingelöst');
  expect(screen.getByLabelText(labels.fields.title).closest('fieldset')?.disabled).toBe(true);
  expect(screen.queryByRole('button', { name: labels.actions.show })).toBeNull();
  expect(state.prepare).not.toHaveBeenCalled();
});

it('renders creation, content and visibility history through the shared history component', async () => {
  state.history.mockResolvedValue(
    ['created', 'updated', 'status_changed'].map((action, i) => ({
      id: String(i),
      action,
      actor: 'Redaktion',
      changedFields: [],
      createdAt: '2026-10-24T12:00:00Z',
    }))
  );
  render(<VoucherEditor id="2" />);
  await screen.findByLabelText(labels.fields.title);
  const details = screen.getByText(labels.history.title).closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  await screen.findByText(labels.history.actions.created);
  expect(screen.getByText(labels.history.actions.updated)).toBeDefined();
  expect(screen.getByText(labels.history.actions.statusChanged)).toBeDefined();
});
it('keeps rich text and category selection in the same content save and removes an unwanted image', async () => {
  await edit();
  fireEvent.click(screen.getByRole('button', { name: labels.rich.htmlMode }));
  fireEvent.change(document.getElementById('voucher-body-html')!, {
    target: { value: '<p>Mit Anmeldung</p>' },
  });
  fireEvent.blur(document.getElementById('voucher-body-html')!);
  fireEvent.click(screen.getByLabelText(labels.fields.categories));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Kultur' }));
  fireEvent.click(screen.getByRole('button', { name: labels.media.add }));
  fireEvent.click(screen.getByRole('button', { name: 'media.picker.removeFromContent' }));
  fireEvent.click(screen.getByRole('button', { name: labels.actions.update }));
  await waitFor(() => expect(state.prepare).toHaveBeenCalledOnce());
  expect(state.prepare.mock.calls[0][0]).toMatchObject({
    body: '<p>Mit Anmeldung</p>',
    categories: [{ name: 'Kultur' }],
    mediaContents: [],
  });
});

it('retains a valid draft when refreshing usage fails', async () => {
  await edit();
  state.get.mockRejectedValue(new Error('unavailable'));
  fireEvent.click(screen.getByRole('button', { name: labels.actions.refresh }));
  await screen.findByText(labels.messages.error);
  expect((screen.getByLabelText(labels.fields.title) as HTMLInputElement).value).toBe('Neu');
  expect(screen.getByText('37 von 100 eingelöst')).toBeDefined();
  expect(state.commit).not.toHaveBeenCalled();
});
it('keeps a failed visibility action separate from destructive content editing', async () => {
  state.visibility.mockRejectedValue(new Error('unavailable'));
  render(<VoucherEditor id="2" />);
  fireEvent.click(await screen.findByRole('button', { name: labels.actions.show }));
  await screen.findByText(labels.messages.error);
  expect(screen.getByRole('button', { name: labels.actions.show })).toBeDefined();
  expect(state.prepare).not.toHaveBeenCalled();
});
it('blocks editing after a malformed recovery marker rather than retrying the write', async () => {
  sessionStorage.setItem('voucher-pending:user:2', '{}');
  render(<VoucherEditor id="2" />);
  const title = await screen.findByLabelText(labels.fields.title);
  fireEvent.click(screen.getByRole('button', { name: labels.actions.reconcile }));
  expect(title.closest('fieldset')?.disabled).toBe(true);
  expect(state.reconcile).not.toHaveBeenCalled();
  expect(state.get).toHaveBeenCalledWith('2', 'user');
  expect(state.commit).not.toHaveBeenCalled();
});

it('uses an exact resource grant to offer visibility to a scoped publisher', async () => {
  publishSessionAccessSnapshot({
    isResolved: true,
    assignedModules: ['vouchers'],
    roles: [],
    permissionActions: ['vouchers.read', 'vouchers.publish'],
    unscopedPermissionActions: ['vouchers.read'],
  });
  render(<VoucherEditor id="2" />);
  await screen.findByRole('button', { name: labels.actions.show });
  expect(screen.getByLabelText(labels.fields.title).closest('fieldset')?.disabled).toBe(true);
});

it('loads every location page automatically and offers alphabetical searchable choices', async () => {
  state.locations
    .mockResolvedValueOnce({ data: [], pagination: { hasNextPage: true } })
    .mockResolvedValueOnce({
      data: [
        { id: '3', name: 'Zoo' },
        { id: '1', name: 'Ärztehaus' },
      ],
      pagination: { hasNextPage: true },
    })
    .mockResolvedValueOnce({
      data: [
        { id: '2', name: 'Bürgerhaus' },
        { id: '4', name: 'Apotheke' },
        { id: '5', name: 'Rathaus' },
        { id: '6', name: 'Sporthalle' },
      ],
      pagination: { hasNextPage: false },
    });
  render(<VoucherEditor />);
  await waitFor(() => expect(state.locations).toHaveBeenCalledTimes(3));
  expect(state.locations).toHaveBeenNthCalledWith(3, 3, 'user');
  expect(screen.queryByRole('button', { name: labels.actions.next })).toBeNull();
  expect(screen.queryByText(labels.confirmation.hint)).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: labels.fields.location }));
  expect(
    within(await screen.findByRole('listbox', { name: labels.fields.location }))
      .getAllByRole('option')
      .map((option) => option.textContent)
  ).toEqual(['Apotheke', 'Ärztehaus', 'Bürgerhaus', 'Rathaus', 'Sporthalle', 'Zoo']);
  const search = screen.getByRole('combobox', { name: labels.fields.locationSearch });
  fireEvent.change(search, { target: { value: 'bürger' } });
  expect(
    within(screen.getByRole('listbox', { name: labels.fields.location }))
      .getAllByRole('option')
      .map((option) => option.textContent)
  ).toEqual(['Bürgerhaus']);
  fireEvent.click(screen.getByRole('option', { name: 'Bürgerhaus' }));
  expect(screen.getByRole('button', { name: labels.fields.location }).textContent).toContain(
    'Bürgerhaus'
  );
  fireEvent.click(screen.getByRole('button', { name: labels.fields.location }));
  fireEvent.change(screen.getByRole('combobox', { name: labels.fields.locationSearch }), {
    target: { value: 'unbekannt' },
  });
  expect(screen.getByText(labels.fields.locationsEmpty)).toBeDefined();
});

it('keeps an existing location fixed and places the redemption hint in the save section', async () => {
  await edit();
  expect(
    (screen.getByRole('button', { name: labels.fields.location }) as HTMLButtonElement).disabled
  ).toBe(true);
  expect(document.getElementById('voucher-section-location')?.textContent).not.toContain(
    labels.confirmation.hint
  );
  expect(document.getElementById('voucher-section-save')?.textContent).toContain(
    labels.confirmation.hint
  );
});

it('reports a failed later location page without losing the draft or loaded choices', async () => {
  state.locations
    .mockResolvedValueOnce({ data: [{ id: '1', name: 'Ort' }], pagination: { hasNextPage: true } })
    .mockRejectedValueOnce(new Error('unavailable'));
  render(<VoucherEditor />);
  const title = await screen.findByLabelText(labels.fields.title);
  fireEvent.change(title, { target: { value: 'Mein Gutschein' } });
  await screen.findByText(labels.messages.error);
  expect((title as HTMLInputElement).value).toBe('Mein Gutschein');
  expect(screen.queryByText(labels.messages.loading)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: labels.fields.location }));
  expect(screen.getByRole('option', { name: 'Ort' })).toBeDefined();
});
