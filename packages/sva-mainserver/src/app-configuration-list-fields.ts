import {
  appConfigurationRegister,
  type AppConfigurationField,
  type AppConfigurationKindOf as KindOf,
  type AppConfigurationWritableField,
} from './app-configuration-register.js';

/** Which register fields hold a list and which a single value (contract, decision 8). */

/** Fields that hold a list of service tiles, changed tile by tile (vouchers, decision 3). */
export type AppConfigurationTileListField = {
  [F in AppConfigurationField]: KindOf<F> extends 'serviceTiles' ? F : never;
}[AppConfigurationField];
/** Fields that hold a list with its own reconciliation (contract, decision 8). */
export type AppConfigurationListField = {
  [F in AppConfigurationField]: KindOf<F> extends 'serviceTiles' | 'newsSections' | 'introSlides'
    ? F
    : never;
}[AppConfigurationField];
export const isAppConfigurationList = (
  field: AppConfigurationField
): field is AppConfigurationListField =>
  ['serviceTiles', 'newsSections', 'introSlides'].includes(appConfigurationRegister[field].kind);
/** Writable fields with a single value: every writable field but the lists. */
export type AppConfigurationValueField = Exclude<
  AppConfigurationWritableField,
  AppConfigurationListField
>;
