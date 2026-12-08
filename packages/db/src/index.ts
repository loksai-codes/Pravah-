import { createDatabaseConnector } from '@aws-amplifygen3/db-js';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const state = globalThis as typeof globalThis & { pravahDb?: PrismaClient };
const cloud = Boolean(process.env.AMPLIFY_BACKEND_BRANCH_ARN ||
  process.env.AMPLIFY_BACKEND_URL?.startsWith('http://localhost:'));
let managed: Promise<PrismaClient> | undefined;

export function getLocalDb() {
  if (!state.pravahDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString || !URL.canParse(connectionString)) {
      throw new Error('Set DATABASE_URL to a valid PostgreSQL connection URL for local database access.');
    }
    const schema = new URL(connectionString).searchParams.get('schema') ?? undefined;
    state.pravahDb = new PrismaClient({ adapter: new PrismaPg({ connectionString }, { schema }) });
  }
  return state.pravahDb;
}

export async function getDb() {
  if (!cloud) return getLocalDb();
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

export { Prisma, type Repo, type Finding } from '@prisma/client';
