import { mergeConfig } from 'vitest/config';
import { createPluginVitestConfig } from '../plugin-sdk/vitest-plugin-config.ts';

export default mergeConfig(createPluginVitestConfig({ name: 'plugin-static-pages' }), {
  test: { coverage: { include: ['src/**/*.{ts,tsx}'] } },
});
