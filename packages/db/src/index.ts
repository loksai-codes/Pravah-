import { createDatabaseConnector } from '@aws-amplifygen3/db-js';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const state = globalThis as typeof globalThis & { pravahDb?: PrismaClient };
const local = () => state.pravahDb ??= new PrismaClient();
const cloud = Boolean(process.env.AMPLIFY_BACKEND_BRANCH_ARN ||
  process.env.AMPLIFY_BACKEND_URL?.startsWith('http://localhost:'));
let managed: Promise<PrismaClient> | undefined;

export async function getDb() {
  if (!cloud) return local();
  managed ??= (async () => {
    const connector = createDatabaseConnector();
    return new PrismaClient({ adapter: new PrismaPg({
      ...await connector.pgConfig(), max: 2, connectionTimeoutMillis: 5000,
    }) });
  })().catch((error: unknown) => {
    managed = undefined;
    throw error;
  });
  return managed;
}

export const db = local();

export { Prisma, type Repo, type Finding } from '@prisma/client';
