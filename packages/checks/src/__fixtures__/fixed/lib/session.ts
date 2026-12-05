import { createHash } from 'node:crypto';
import { prisma } from './db';

export async function getUser(request: Request) {
  const value = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!value) return null;
  const sessionHash = createHash('sha256').update(value).digest('hex');
  return prisma.user.findUnique({ where: { sessionHash }, select: { id: true } });
}
