import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { prisma } from './db';

export const sessionCookie = 'chaicart_session';

export function hashSession(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function getUser() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;

  return prisma.user.findUnique({
    where: { sessionHash: hashSession(token) },
    select: { id: true },
  });
}