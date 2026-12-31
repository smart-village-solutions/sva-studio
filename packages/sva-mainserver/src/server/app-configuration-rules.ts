import {
  appConfigurationRegister as register,
  type AppConfigurationField,
} from '../app-configuration-register.js';
import type { AppConfigurationDerive } from './app-configuration-projection.js';
import type { ModuleRules } from './app-configuration-rules-types.js';
import { eventsRules } from './app-configuration-rules-events.js';
import { newsRules } from './app-configuration-rules-news.js';
import { weatherRules } from './app-configuration-rules-weather.js';

/** Module rules by plugin; a plugin without special behaviour has no entry. */
const moduleRules: Partial<Record<string, ModuleRules>> = {
  weather: weatherRules,
  events: eventsRules,
  news: newsRules,
};

/** Rules of the plugins whose fields are named; other modules never run. */
export const rulesFor = (fields: readonly AppConfigurationField[]): ModuleRules[] =>
  [...new Set(fields.map((field) => register[field].plugin))].flatMap(
    (plugin) => moduleRules[plugin] ?? []
  );

/** Derived read fields of every module. */
export const allDerive = (): AppConfigurationDerive =>
  Object.assign({}, ...Object.values(moduleRules).map((rules) => rules?.derive ?? {}));
