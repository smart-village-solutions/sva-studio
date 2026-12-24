import {
  Button,
  Input,
  StudioField,
  StudioFieldGroup,
} from '@sva/studio-ui-react';
import { IconChevronDown, IconChevronUp, IconTrash } from '@tabler/icons-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useFieldArray, useForm, type UseFormRegister } from 'react-hook-form';

import { t } from '../../i18n';
import type { ExampleProps } from './catalog';

type RepeatableLinkForm = { links: { url: string; description: string }[] };

function RepeatableLinkRow({
  id,
  index,
  count,
  register,
  onMove,
  onRemove,
}: Readonly<{
  id: string;
  index: number;
  count: number;
  register: UseFormRegister<RepeatableLinkForm>;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}>) {
  const position = index + 1;
  const actions = [
    { key: 'up', Icon: IconChevronUp, disabled: index === 0, run: () => onMove(index, index - 1) },
    {
      key: 'down',
      Icon: IconChevronDown,
      disabled: position === count,
      run: () => onMove(index, index + 1),
    },
    { key: 'remove', Icon: IconTrash, disabled: count === 1, run: () => onRemove(index) },
  ] as const;

  return (
    <fieldset className="min-w-0 rounded-lg border border-border bg-card p-4">
      <legend className="px-1 text-sm font-semibold">
        {t('uiPatterns.repeatableFields.row', { position })}
      </legend>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <StudioFieldGroup columns={2} className="min-w-0 flex-1">
          <StudioField id={`${id}-url`} label={t('uiPatterns.repeatableFields.url')} required>
            <Input id={`${id}-url`} type="url" required {...register(`links.${index}.url`)} />
          </StudioField>
          <StudioField
            id={`${id}-description`}
            label={t('uiPatterns.repeatableFields.description')}
          >
            <Input id={`${id}-description`} {...register(`links.${index}.description`)} />
          </StudioField>
        </StudioFieldGroup>
        <div className="flex flex-wrap gap-2">
          {actions.map(({ key, Icon, disabled, run }) => (
            <Button
              key={key}
              type="button"
              size="icon"
              variant="secondary"
              aria-label={t(`uiPatterns.repeatableFields.${key}`, { position })}
              disabled={disabled}
              onClick={run}
            >
              <Icon size={18} aria-hidden="true" />
            </Button>
          ))}
        </div>
      </div>
    </fieldset>
  );
}

export function RepeatableFieldsExample({ state }: ExampleProps) {
  const id = useId();
  const [announcement, setAnnouncement] = useState('');
  const focusRow = useRef<number | null>(null);
  const blankLink = { url: '', description: '' };
  const { control, register, setFocus } = useForm<RepeatableLinkForm>({
    defaultValues: {
      links:
        state === 'empty'
          ? [blankLink]
          : [
              {
                url: 'https://example.org/program',
                description: t('uiPatterns.repeatableFields.program'),
              },
              {
                url: 'https://example.org/contact',
                description: t('uiPatterns.repeatableFields.contact'),
              },
            ],
    },
  });
  const { fields, append, move, remove } = useFieldArray({ control, name: 'links' });

  useEffect(() => {
    if (focusRow.current === null) return;
    setFocus(`links.${focusRow.current}.url`);
    focusRow.current = null;
  }, [fields, setFocus]);

  const moveLink = (from: number, to: number) => {
    focusRow.current = to;
    move(from, to);
    setAnnouncement(t('uiPatterns.repeatableFields.moved', { from: from + 1, to: to + 1 }));
  };

  const removeLink = (index: number) => {
    focusRow.current = Math.min(index, fields.length - 2);
    remove(index);
    setAnnouncement(
      t('uiPatterns.repeatableFields.removed', { position: index + 1, count: fields.length - 1 })
    );
  };

  const addLink = () => {
    append(blankLink);
    setAnnouncement(t('uiPatterns.repeatableFields.added', { position: fields.length + 1 }));
  };

  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-muted-foreground">{t('uiPatterns.repeatableFields.minimum')}</p>
      <ol className="space-y-3" role="list">
        {fields.map((field, index) => (
          <li key={field.id}>
            <RepeatableLinkRow
              id={`${id}-link-${index}`}
              index={index}
              count={fields.length}
              register={register}
              onMove={moveLink}
              onRemove={removeLink}
            />
          </li>
        ))}
      </ol>
      <Button type="button" variant="secondary" onClick={addLink}>
        {t('uiPatterns.repeatableFields.add')}
      </Button>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
