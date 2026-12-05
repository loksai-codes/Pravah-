import { env } from 'node:process';

const config = {
  distDir: env.PRAVAH_E2E_PASSWORD && env.NODE_ENV === 'development'
    ? '.next-playwright'
    : '.next',
};

export default config;
