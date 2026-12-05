import { PrismaClient as Client } from '@prisma/client';
import { createLogger as makeLogger } from 'winston';
import axios from 'axios';

const db = new Client();
const logger = makeLogger().child({});
const unrelated = { user: { delete() {} } };

export const PATCH = async (req: Request) => {
  const { email: contact } = await req.json();
  const body = await req.json();
  const nickname = body.profile.name;
  const base = { email: contact };
  let payload = { old: true };
  payload = { ...base, nickname };
  logger.info('updated', payload);
  axios.post('/test', { email: contact });
  fetch('/test', { body: JSON.stringify(payload), method: 'POST' });
  await db.user.upsert({ where: { id: 'example' }, create: base, update: base });
  await db.profile.deleteMany({ where: { userId: 'example' } });
  unrelated.user.delete();
};

export function helper(req: Request) {
  return req.json();
}
