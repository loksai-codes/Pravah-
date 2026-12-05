import makeLogger from 'pino';
import http from 'axios';
import { track as send } from './analytics';

const logger = makeLogger().child({});

export function capture(input: { email: string; phone: string }) {
  const original = { phone: input.phone };
  const envelope = { ...original, email: input.email };
  logger.warn(envelope.phone);
  console.log(envelope);
  http({ url: '/example', data: envelope });
  send('signup', envelope);
}

export function local(console: { log(value: string): void }) {
  console.log('not a sink');
}
