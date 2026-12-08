import { env } from 'node:process';

const config = {
  distDir: env.PRAVAH_E2E_PASSWORD && env.NODE_ENV === 'development'
    ? '.next-playwright'
    : '.next',
  outputFileTracingIncludes: {
    // Prisma opens this file at query time, so the standalone trace must include it.
    '/*': ['../../node_modules/.pnpm/@prisma+client@*/node_modules/.prisma/client/query_compiler_bg.wasm'],
  },
};

export default config;
