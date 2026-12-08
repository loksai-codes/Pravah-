export function accountRoute(
  operation: 'erase' | 'export',
  models: string[],
  fields: string[],
  express = false,
) {
  const prefix = express ? './' : '../../../../lib/';
  const header =
    (express ? "import type { Request, Response } from 'express';\n" : '') +
    `import { prisma } from '${prefix}db';
import { getUser } from '${prefix}session';
`;
  const method = operation === 'erase' ? 'DELETE' : 'GET';
  const handler = express
    ? `export async function ${method}(request: Request, response: Response) {`
    : `export async function ${method}(${method === 'DELETE' ? 'request: Request' : ''}) {`;
  const stop = (status: number) =>
    express
      ? `response.status(${status}).end(); return;`
      : `return new Response(null, { status: ${status} });`;
  const principal = express ? 'await getUser(request)' : 'await getUser()';
  const readClient = express ? 'prisma' : 'tx';
  const expectedOrigin = express
    ? "request.get('origin') !== process.env.PRAVAH_ACCOUNT_ORIGIN || !process.env.PRAVAH_ACCOUNT_ORIGIN"
    : "request.headers.get('origin') !== new URL(request.url).origin";
  if (operation === 'erase')
    return (
      header +
      `
${handler}
  if (${expectedOrigin}) {
    ${stop(403)}
  }
  const sessionUser = ${principal};
  if (!sessionUser) { ${stop(401)} }
  await prisma.$transaction(async (tx) => {
${models.map((model) => `    await tx.${model}.deleteMany({ where: { userId: sessionUser.id } });`).join('\n')}
    await tx.user.deleteMany({ where: { id: sessionUser.id } });
  });
  ${stop(204)}
}
`
    );
  return (
    header +
    `
${handler}
  const sessionUser = ${principal};
  if (!sessionUser) { ${stop(401)} }
  ${express ? '' : 'return prisma.$transaction(async (tx) => {'}
    const user = await ${readClient}.user.findUnique({ where: { id: sessionUser.id }, select: { ${fields.map((field) => field + ': true').join(', ')} } });
    if (!user) { ${stop(404)} }
${models.map((model) => `    const ${model} = await ${readClient}.${model}.findMany({ where: { userId: sessionUser.id } });`).join('\n')}
    ${express ? "response.set('Cache-Control', 'no-store');\n    " : ''}return ${express ? 'response' : 'Response'}.json({ user${models.map((model) => ', ' + model).join('')} }${express ? '' : ", { headers: { 'Cache-Control': 'no-store' } }"});
  ${express ? '' : '});'}
}
`
  );
}

export const consentModel = `model Consent {
  id            String    @id @default(cuid())
  userId        String
  user          User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  purpose       String
  noticeVersion String
  grantedAt     DateTime  @default(now())
  withdrawnAt   DateTime?

  @@index([userId, purpose])
}
`;

export const consentMigration = '20261205000100_pravah_consent';

export const sqliteConsent = `ALTER TABLE "Order" ADD COLUMN "purpose" TEXT;
CREATE TABLE "Consent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "noticeVersion" TEXT NOT NULL,
    "grantedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" DATETIME,
    CONSTRAINT "Consent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Consent_userId_purpose_idx" ON "Consent"("userId", "purpose");
`;

export function generatedTest(
  operation: 'erase' | 'export' | 'redaction' | 'consent',
  models: string[] = [],
  express = false,
  actionsFile = 'app/actions.ts',
) {
  const header = `import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
`;
  const loader = `import ts from 'typescript';

function load(path, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, (name) => {
    assert.ok(Object.hasOwn(dependencies, name), 'Unexpected import: ' + name);
    return dependencies[name];
  });
  return exports;
}

`;
  if (operation === 'redaction')
    return (
      header +
      loader +
      `test('redacts personal values', () => {
  const { redactPersonal, redactLogFields } = load('./pravah-redaction.ts');
  assert.equal(redactPersonal('fictional@example.test'), '[REDACTED]');
  assert.equal(redactPersonal({ line1: 'Fictional address' }), '[REDACTED]');
  assert.deepEqual(redactLogFields({ orderId: 'order', nested: { phone: 'fictional', dateOfBirth: 'fictional' } }),
    { orderId: 'order', nested: { phone: '[REDACTED]', dateOfBirth: '[REDACTED]' } });
});
`
    );
  if (operation === 'consent')
    return (
      header +
      loader +
      `
import { z } from 'zod';

test('signup requires affirmative consent and records its purpose and notice', async () => {
  const writes = [];
  const { signup } = load(${JSON.stringify('./' + actionsFile)}, {
    'node:crypto': { randomBytes: () => Buffer.alloc(32) },
    '@prisma/client': {},
    zod: { z },
    'next/headers': { cookies: async () => ({ set() {} }) },
    'next/navigation': { redirect: (path) => { throw new Error(path); } },
    '../lib/analytics': {},
    '../lib/catalog': {},
    '../lib/db': { prisma: { user: { create: async ({ data }) => { writes.push(data); } } } },
    '../lib/logger': {},
    '../lib/session': { hashSession: () => 'fictional-session' },
    '../pravah-redaction': {},
  });
  const input = { name: 'Demo User', email: 'demo@example.test', phone: '1234567890',
    dateOfBirth: '2000-01-01', panNumber: '' };
  ${
    express
      ? `let status;
  const res = { status(value) { status = value; return this; }, end() {} };
  await signup({ body: input }, res);
  assert.equal(status, 400);
  assert.equal(writes.length, 0);
  await signup({ body: { ...input, consent: true } }, res);`
      : `const form = new URLSearchParams(input);
  await assert.rejects(signup(form), /signup\\?error=invalid/);
  assert.equal(writes.length, 0);
  form.set('consent', 'on');
  await assert.rejects(signup(form), /checkout/);`
  }
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].consent, { create: { purpose: 'account-registration', noticeVersion: '1' } });
  const migration = readFileSync(new URL('./prisma/migrations/${consentMigration}/migration.sql', import.meta.url), 'utf8');
  assert.match(migration, /FOREIGN KEY \\("userId"\\) REFERENCES "User" \\("id"\\) ON DELETE CASCADE/);
});
`
    );
  const isErase = operation === 'erase';
  const prefix = express ? './' : '../../../../lib/';
  return (
    header +
    loader +
    `test('${operation} is scoped to the session, never a supplied user ID', async () => {
  const calls = [];
  let session = null;
  const user = { id: 'owner' };
  const tx = {
    user: {
      findUnique: async ({ where }) => { calls.push(where); return user; },
      deleteMany: async ({ where }) => { calls.push(where); },
    },
  };
  for (const model of ${JSON.stringify(models)}) {
    tx[model] = {
      findMany: async ({ where }) => { calls.push(where); return [user]; },
      deleteMany: async ({ where }) => { calls.push(where); },
    };
  }
  const routes = load('${express ? './lib/pravah-' + operation + '.ts' : './app/api/account/' + operation + '/route.ts'}', {
    '${prefix}db': { prisma: { ...tx, $transaction: async (callback) => callback(tx) } },
    '${prefix}session': { getUser: async () => session },
  });
  const request = new Request('https://example.test/api/account/${operation}?userId=victim', {
    method: '${isErase ? 'DELETE' : 'GET'}', headers: { Origin: 'https://example.test' },
  });
  const handler = routes.${isErase ? 'DELETE' : 'GET'};
  ${
    express
      ? `const handle = async () => {
    let status = 200;
    let body;
    const response = {
      status(value) { status = value; return this; },
      end() { return this; },
      set() { return this; },
      json(value) { body = value; return this; },
    };
    process.env.PRAVAH_ACCOUNT_ORIGIN = 'https://example.test';
    await handler({ get: () => 'https://example.test', query: { userId: 'victim' } }, response);
    return { status, json: async () => body };
  };`
      : 'const handle = handler;'
  }
  assert.equal((await handle(request)).status, 401);
  assert.equal(calls.length, 0);
  session = user;
  const response = await handle(request);
  assert.equal(response.status, ${isErase ? 204 : 200});
  ${isErase ? '' : 'assert.equal((await response.json()).user.id, user.id);'}
  assert.equal(calls.length, ${models.length + 1});
  assert.ok(calls.every((where) => Object.values(where).length === 1 && Object.values(where)[0] === user.id));
});
`.replace(/^  +$/gm, '')
  );
}
