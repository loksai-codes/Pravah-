import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    passWithNoTests: true,
    exclude: [...configDefaults.exclude, '**/e2e/**'],
    server: { deps: { inline: ['next-auth'] } },
  },
});
