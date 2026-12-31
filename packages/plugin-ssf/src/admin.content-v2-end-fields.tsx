import { usePluginTranslation } from '@sva/plugin-sdk';
import { SsfV2Field, type SsfV2EditorProps } from './admin.content-v2-field-control.js';
import type { SsfRuntimeContentV2Fields } from './content-v2-contracts.js';
import { conversationEndTextFields } from './content-v2-editor-contracts.js';

type Props = SsfV2EditorProps<SsfRuntimeContentV2Fields> & {
  path: readonly (string | number)[];
};

export function ConversationEndFields({ path, ...props }: Readonly<Props>) {
  const pt = usePluginTranslation('ssf');
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="font-semibold">{pt('v2.conversationEnd')}</legend>
      {conversationEndTextFields.map((key) => (
        <SsfV2Field key={key} {...props} path={[...path, key]} labelKey={`v2.${key}`} kind="textarea" />
      ))}
    </fieldset>
  );
}
