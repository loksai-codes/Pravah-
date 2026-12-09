import { describe, expect, it } from 'vitest';
import { diagnosticTail } from './hosted-fix.js';

describe('hosted fix diagnostics', () => {
  it('keeps tool diagnostics while omitting source, tokens, and runner directives', () => {
    const secret = 'worker-credential-canary';
    const output = [
      '::add-mask::' + secret,
      'Authorization: Basic ' +
        Buffer.from('x-access-token:' + secret).toString('base64'),
      'ERR_PNPM_NO_OFFLINE_TARBALL Missing https://registry.npmjs.org/effect/-/effect-3.21.0.tgz.',
      'ERR_PNPM_FETCH_401 GET https://registry.npmjs.org/app/-/' +
        secret +
        '.tgz',
      'app/checkout.ts(10,2): error TS2322: source value "' + secret + '"',
      'Error: P1012: local schema contents',
      'not ok 1 - customer@example.test',
    ].join('\n');
    expect(diagnosticTail(output, [secret])).toEqual([
      'ERR_PNPM_NO_OFFLINE_TARBALL (effect-3.21.0.tgz)',
      'ERR_PNPM_FETCH_401',
      'TypeScript error TS2322',
      'Prisma error P1012',
      'not ok 1',
    ]);
  });
});
