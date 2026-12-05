import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/.amplify/',
      '**/.open-next/',
      '**/.next/',
      '**/.next-playwright/',
      '**/.turbo/',
      '**/dist/',
      '**/build/',
      '**/out/',
      '**/cdk.out/',
      '**/.cdk.staging/',
      '**/coverage/',
      '**/playwright-report/',
      '**/test-results/',
      '**/blob-report/',
      '**/next-env.d.ts',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
);
