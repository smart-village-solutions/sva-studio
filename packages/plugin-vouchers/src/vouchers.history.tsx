import { useState } from 'react';
import { fetchIamContentHistory, usePluginTranslation } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';
export function VoucherHistory({
  id,
}: Readonly<{
  id: string;
}>) {
  const t = usePluginTranslation('vouchers');
  const [open, setOpen] = useState(false);
  return (
    <details
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-lg border border-border p-4"
    >
      <summary className="cursor-pointer font-medium">{t('history.title')}</summary>
      {open && (
        <StudioContentHistory
          contentId={id}
          contentType={'vouchers.voucher'}
          loadHistory={(contentId, signal) =>
            fetchIamContentHistory(contentId, { contentType: 'vouchers.voucher', signal })
          }
          translate={t}
          labels={{ error: t('history.errors.load') }}
        />
      )}
    </details>
  );
}
