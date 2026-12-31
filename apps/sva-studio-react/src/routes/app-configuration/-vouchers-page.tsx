import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { ModulePageShell } from './-module-page-shell';
import { VouchersForm } from './-vouchers-form';

/** App › Module › Gutscheine (#2191): tiles of the voucher start page in the file `voucherHome`. */
export const AppModuleVouchersPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="vouchers"
      document="voucherHome"
      unreadableKey="vouchers.unreadable"
      titleKey="vouchers.title"
      readOnlyTitleKey="vouchers.titleReadOnly"
      descriptionKey="vouchers.description"
      readOnlyTextKey="vouchers.readOnly"
      renderForm={(props) => <VouchersForm {...props} />}
    />
  </ContentEditorLeaveBoundary>
);
