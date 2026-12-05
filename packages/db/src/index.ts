import { PrismaClient } from '@prisma/client';

const processState = globalThis as typeof globalThis & { pravahDb?: PrismaClient };
export const db = processState.pravahDb ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') processState.pravahDb = db;

export { Prisma, type Repo, type Finding } from '@prisma/client';
