import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.next/**', '**/.next-playwright/**', '**/test-results/**', '**/next-env.d.ts'] },
  js.configs.recommended,
  tseslint.configs.recommended,
);
