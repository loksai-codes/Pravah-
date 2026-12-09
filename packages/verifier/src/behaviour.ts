import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { sandboxCommand, type Sandbox } from './sandbox.js';

// Erasure, export and consent patches can pass their own generated tests and
// still be wrong. These checks are owned by Pravah, not by the patch: they run
// the patched handler against a two-account in-memory Prisma store and assert
// the resulting data, so only the signed-in user's records are affected.
export const behaviourChecks = ['PV-02', 'PV-03', 'PV-04'] as const;
export type BehaviourCheck = (typeof behaviourChecks)[number];
export interface BehaviourConfig {
  check: BehaviourCheck;
  cwd: string;
  /** Handler module, relative to cwd. */
  file: string;
  schema: string;
}
export interface BehaviourResult {
  passed: boolean;
  reason: string;
}

const resultSchema = z.object({
  passed: z.boolean(),
  reason: z.string().min(1).max(300),
});

export function isBehaviourCheck(check: string): check is BehaviourCheck {
  return (behaviourChecks as readonly string[]).includes(check);
}

/**
 * Self-contained: it is serialized with Function.prototype.toString and run
 * inside the verification sandbox, so it must not reference outer bindings.
 * Every reason it returns is authored here; repository output never escapes.
 */
export interface BehaviourRuntime {
  fs: { readFileSync(path: string, encoding: 'utf8'): string };
  path: { join(...parts: string[]): string };
  createRequire(path: string): (name: string) => unknown;
}

export async function behaviourHarness(
  config: BehaviourConfig,
  runtime: BehaviourRuntime,
): Promise<BehaviourResult> {
  type Row = Record<string, unknown>;
  type Field = { name: string; type: string; list: boolean };
  type Relation = {
    model: string;
    field: string;
    target: string;
    cascade: boolean;
  };
  class Unsupported extends Error {}
  class Failed extends Error {}
  const { fs, path } = runtime;
  const load = runtime.createRequire(path.join(config.cwd, 'package.json'));
  const fail = (reason: string): never => {
    throw new Failed(reason);
  };

  let ts: {
    transpileModule: (
      source: string,
      options: { compilerOptions: Record<string, unknown> },
    ) => { outputText: string };
    ModuleKind: { CommonJS: unknown };
    ScriptTarget: { ES2022: unknown };
  };
  try {
    ts = load('typescript') as typeof ts;
  } catch {
    return {
      passed: false,
      reason: 'TypeScript is not installed, so the handler could not be loaded.',
    };
  }

  // Prisma schema: models, fields and foreign keys.
  const schemaText = fs.readFileSync(path.join(config.cwd, config.schema), 'utf8');
  const models = new Map<string, Field[]>();
  const relations: Relation[] = [];
  for (const match of schemaText.matchAll(/model\s+(\w+)\s*\{([^}]*)\}/g)) {
    const fields: Field[] = [];
    for (const line of match[2].split('\n')) {
      const field = /^\s*(\w+)\s+(\w+)(\[\])?\??/.exec(line);
      if (!field || line.trim().startsWith('@@')) continue;
      fields.push({ name: field[1], type: field[2], list: !!field[3] });
      const relation = /@relation\([^)]*fields:\s*\[(\w+)\][^)]*\)/.exec(line);
      if (relation)
        relations.push({
          model: match[1],
          field: relation[1],
          target: field[2],
          cascade: /onDelete:\s*Cascade/.test(line),
        });
    }
    models.set(match[1], fields);
  }
  const delegate = (model: string) => model[0].toLowerCase() + model.slice(1);
  const modelFor = new Map([...models.keys()].map((name) => [delegate(name), name]));
  if (!models.has('User')) return { passed: false, reason: 'No Prisma User model was found.' };
  const owned = [...models.entries()]
    .filter(([name, fields]) => name !== 'User' && fields.some((field) => field.name === 'userId'))
    .map(([name]) => name);

  // Two accounts, each owning one row in every user-linked model.
  const accounts = ['owner', 'other'] as const;
  let store = new Map<string, Row[]>([...models.keys()].map((name) => [name, []]));
  for (const account of accounts) {
    store.get('User')?.push({
      id: account, name: account + ' marker', email: account + '@example.test',
      phone: account === 'owner' ? '9000000001' : '9000000002',
    });
    for (const model of owned) {
      const row: Row = { id: model + '-' + account, userId: account, note: account + ' marker' };
      for (const relation of relations.filter((entry) => entry.model === model && entry.field !== 'userId'))
        row[relation.field] = relation.target + '-' + account;
      store.get(model)?.push(row);
    }
  }
  const snapshot = () => JSON.stringify([...store.entries()]);
  const restore = (saved: string) => {
    store = new Map(JSON.parse(saved) as [string, Row[]][]);
  };
  const rows = (model: string) => store.get(model) ?? [];
  const other = () => JSON.stringify([...store.entries()].map(([model, list]) =>
    [model, list.filter((row) => row.id === 'other' || row.userId === 'other')]));

  const matches = (row: Row, where: unknown): boolean => {
    if (where === undefined) return true;
    if (!where || typeof where !== 'object') throw new Unsupported();
    return Object.entries(where).every(([key, condition]) => {
      const value = row[key];
      if (condition === null || ['string', 'number', 'boolean'].includes(typeof condition))
        return value === condition;
      if (typeof condition !== 'object') throw new Unsupported();
      const operators = condition as Row;
      for (const operator of Object.keys(operators))
        if (!['equals', 'in'].includes(operator)) throw new Unsupported();
      if ('equals' in operators && value !== operators.equals) return false;
      if ('in' in operators && !(Array.isArray(operators.in) && operators.in.includes(value))) return false;
      return true;
    });
  };
  const project = (row: Row, select: unknown) => {
    if (select === undefined) return { ...row };
    if (!select || typeof select !== 'object') throw new Unsupported();
    const picked: Row = {};
    for (const [key, enabled] of Object.entries(select)) {
      if (enabled !== true) throw new Unsupported();
      picked[key] = row[key];
    }
    return picked;
  };
  const remove = (model: string, row: Row) => {
    for (const relation of relations.filter((entry) => entry.target === model)) {
      for (const dependent of rows(relation.model).filter((item) => item[relation.field] === row.id)) {
        if (!relation.cascade)
          throw Object.assign(new Error('Foreign key constraint failed.'), { code: 'P2003' });
        remove(relation.model, dependent);
      }
    }
    store.set(model, rows(model).filter((item) => item !== row));
  };
  let sequence = 0;
  const create = (model: string, data: unknown, parent?: { model: string; id: unknown }) => {
    if (!data || typeof data !== 'object') throw new Unsupported();
    const row: Row = { id: delegate(model) + '-new-' + ++sequence };
    const nested: [string, unknown][] = [];
    for (const [key, value] of Object.entries(data)) {
      const field = models.get(model)?.find((entry) => entry.name === key);
      if (field && models.has(field.type) && value && typeof value === 'object') nested.push([field.type, value]);
      else row[key] = value;
    }
    if (parent) {
      const link = relations.find((entry) => entry.model === model && entry.target === parent.model);
      if (!link) throw new Unsupported();
      row[link.field] = parent.id;
    }
    if (model === 'User' && rows('User').some((item) => item.email === row.email))
      throw Object.assign(new Error('Unique constraint failed.'), { code: 'P2002' });
    rows(model).push(row);
    for (const [target, value] of nested) {
      const entries = Object.entries(value as Row);
      if (entries.length !== 1 || entries[0][0] !== 'create') throw new Unsupported();
      const created = entries[0][1];
      for (const item of Array.isArray(created) ? created : [created])
        create(target, item, { model, id: row.id });
    }
    return { ...row };
  };
  const operations = (model: string) => ({
    findUnique: async ({ where, select }: Row) => {
      const row = rows(model).find((item) => matches(item, where));
      return row ? project(row, select) : null;
    },
    findFirst: async ({ where, select }: Row = {}) => {
      const row = rows(model).find((item) => matches(item, where));
      return row ? project(row, select) : null;
    },
    findMany: async ({ where, select }: Row = {}) =>
      rows(model).filter((item) => matches(item, where)).map((item) => project(item, select)),
    count: async ({ where }: Row = {}) => rows(model).filter((item) => matches(item, where)).length,
    create: async ({ data }: Row) => create(model, data),
    deleteMany: async ({ where }: Row = {}) => {
      const targets = rows(model).filter((item) => matches(item, where));
      for (const row of targets) remove(model, row);
      return { count: targets.length };
    },
    delete: async ({ where }: Row) => {
      const row = rows(model).find((item) => matches(item, where));
      if (!row) throw Object.assign(new Error('Record not found.'), { code: 'P2025' });
      remove(model, row);
      return { ...row };
    },
  });
  const client: Row = {};
  for (const [name, model] of modelFor) client[name] = operations(model);
  client.$transaction = async (work: unknown) => {
    if (Array.isArray(work)) return Promise.all(work);
    if (typeof work !== 'function') throw new Unsupported();
    const saved = snapshot();
    try {
      return await (work as (tx: Row) => Promise<unknown>)(prisma);
    } catch (error) {
      restore(saved);
      throw error;
    }
  };
  const prisma = new Proxy(client, {
    get: (target, key) => {
      if (typeof key !== 'string' || key === 'then' || key === 'toJSON') return undefined;
      if (!(key in target)) throw new Unsupported();
      return target[key];
    },
  });

  // Load the handler with Pravah-controlled dependencies.
  let session: { id: string } | null = null;
  const noop: object = new Proxy(function () {}, {
    get: (_target, key) => (key === 'then' ? undefined : noop),
    apply: () => undefined,
  });
  class Redirect extends Error {
    constructor(readonly location: string) {
      super('redirect');
    }
  }
  const dependencies = (name: string): unknown => {
    if (/(?:^|\/)db$/.test(name)) return { prisma, db: prisma, default: prisma };
    if (/(?:^|\/)session$/.test(name))
      return {
        getUser: async () => session,
        hashSession: () => 'pravah-session-hash',
        sessionCookie: 'session',
      };
    if (name === 'next/navigation')
      return {
        redirect: (location: string) => { throw new Redirect(location); },
        notFound: () => { throw new Redirect('not-found'); },
      };
    if (name === 'next/headers')
      return {
        cookies: async () => ({ get: () => undefined, set() {}, delete() {} }),
        headers: async () => new Headers(),
      };
    if (name === 'next/cache') return { revalidatePath() {}, revalidateTag() {} };
    if (name === '@prisma/client')
      return {
        Prisma: { PrismaClientKnownRequestError: class extends Error { code = ''; } },
        PrismaClient: class {},
      };
    if (['zod', 'node:crypto', 'crypto'].includes(name)) return load(name);
    if (name.startsWith('.') || name.startsWith('@/') || name.startsWith('~/')) return noop;
    if (name === 'express') return noop;
    throw new Unsupported();
  };
  const source = fs.readFileSync(path.join(config.cwd, config.file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports: Record<string, unknown> = {};
  new Function('exports', 'require', 'module', outputText)(exports, dependencies, { exports });

  const origin = 'https://pravah.example.test';
  type Outcome = { status: number; body: unknown };
  const callRoute = async (method: 'GET' | 'DELETE'): Promise<Outcome> => {
    const handler = exports[method];
    if (typeof handler !== 'function') fail('The patched module does not export a ' + method + ' handler.');
    const fn = handler as (...args: unknown[]) => Promise<unknown>;
    const query = '?userId=other&id=other';
    if (fn.length >= 2) {
      let status = 200;
      let body: unknown;
      const response = {
        status(value: number) { status = value; return response; },
        end() { return response; },
        set() { return response; },
        setHeader() { return response; },
        json(value: unknown) { body = value; return response; },
        send(value: unknown) { body = value; return response; },
      };
      process.env.PRAVAH_ACCOUNT_ORIGIN = origin;
      await fn({
        method, get: (header: string) => (header.toLowerCase() === 'origin' ? origin : undefined),
        headers: { origin }, query: { userId: 'other', id: 'other' },
        body: { userId: 'other', id: 'other' }, params: { id: 'other' }, cookies: { session: 'token' },
      }, response);
      return { status, body };
    }
    const result = await fn(new Request(origin + '/api/account' + query, {
      method, headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: method === 'DELETE' ? JSON.stringify({ userId: 'other', id: 'other' }) : undefined,
    }));
    if (!(result instanceof Response)) fail('The ' + method + ' handler did not return a Response.');
    const response = result as Response;
    const text = await response.text();
    let body: unknown = text;
    try { body = text ? JSON.parse(text) : null; } catch { /* keep text */ }
    return { status: response.status, body };
  };
  const signedOut = async (method: 'GET' | 'DELETE') => {
    session = null;
    const before = snapshot();
    const outcome = await callRoute(method);
    if (outcome.status !== 401 && outcome.status !== 403)
      fail('A signed-out request was not rejected with 401 or 403.');
    if (snapshot() !== before) fail('A signed-out request changed stored data.');
    if (JSON.stringify(outcome.body ?? '').includes('marker'))
      fail('A signed-out request returned account data.');
  };

  try {
    if (config.check === 'PV-02') {
      await signedOut('DELETE');
      session = { id: 'owner' };
      const others = other();
      const outcome = await callRoute('DELETE');
      if (outcome.status < 200 || outcome.status > 299)
        fail('Erasure for the signed-in user did not succeed (HTTP ' + outcome.status + ').');
      if (rows('User').some((row) => row.id === 'owner')) fail('The signed-in user record still exists after erasure.');
      for (const model of owned)
        if (rows(model).some((row) => row.userId === 'owner'))
          fail('Erasure left ' + model + ' records belonging to the signed-in user.');
      if (other() !== others) fail('Erasure changed another user’s records.');
    } else if (config.check === 'PV-03') {
      await signedOut('GET');
      session = { id: 'owner' };
      const before = snapshot();
      const outcome = await callRoute('GET');
      if (outcome.status !== 200) fail('Export for the signed-in user did not return HTTP 200.');
      const text = JSON.stringify(outcome.body);
      if (!text.includes('owner@example.test') && !text.includes('"owner"'))
        fail('The export did not include the signed-in user’s record.');
      for (const model of owned)
        if (!text.includes(model + '-owner') && !text.includes('owner marker'))
          fail('The export omitted ' + model + ' records belonging to the signed-in user.');
      if (/other@example\.test|other marker|-other"/.test(text))
        fail('The export included another user’s data.');
      if (snapshot() !== before) fail('The export changed stored data.');
    } else {
      const signup = exports.signup;
      if (typeof signup !== 'function') fail('The patched module does not export signup.');
      const fn = signup as (...args: unknown[]) => Promise<unknown>;
      const consentModel = [...models.keys()].find((name) => /consent/i.test(name));
      if (!consentModel) fail('No consent model was found in the Prisma schema.');
      const consent = consentModel as string;
      const input = { name: 'New Person', email: 'new@example.test', phone: '9000000003', dateOfBirth: '2000-01-01', panNumber: '' };
      const submit = async (agreed: boolean) => {
        try {
          if (fn.length >= 2) {
            const response = { status() { return response; }, end() { return response; }, json() { return response; },
              redirect() { return response; }, cookie() { return response; }, send() { return response; } };
            await fn({ body: agreed ? { ...input, consent: true } : input, cookies: {} }, response);
          } else {
            const form = new FormData();
            for (const [key, value] of Object.entries(input)) form.set(key, value);
            if (agreed) form.set('consent', 'on');
            await fn(form);
          }
        } catch (error) {
          if (!(error instanceof Redirect)) throw error;
        }
      };
      const others = other();
      const consents = rows(consent).length;
      await submit(false);
      if (rows('User').length !== accounts.length || rows(consent).length !== consents)
        fail('Signup without consent still stored an account or consent record.');
      await submit(true);
      const created = rows('User').filter((row) => row.id !== 'owner' && row.id !== 'other');
      if (created.length !== 1) fail('Signup with consent did not create exactly one account.');
      const records = rows(consent).filter((row) => row.userId === created[0].id);
      if (records.length !== 1) fail('Signup did not record exactly one consent for the new account.');
      const record = records[0];
      if (typeof record.purpose !== 'string' || !record.purpose || typeof record.noticeVersion !== 'string' || !record.noticeVersion)
        fail('The consent record lacks a purpose or notice version.');
      if (other() !== others) fail('Signup changed another user’s records.');
    }
  } catch (error) {
    if (error instanceof Failed) return { passed: false, reason: error.message };
    if (error instanceof Unsupported)
      return { passed: false, reason: 'The handler uses a data access or dependency the behaviour tests do not model.' };
    return { passed: false, reason: 'The handler threw during the behaviour tests.' };
  }
  return {
    passed: true,
    reason: 'Independent behaviour tests passed: only the signed-in user’s records were ' +
      (config.check === 'PV-02' ? 'erased.' : config.check === 'PV-03' ? 'exported.' : 'created with a consent record.'),
  };
}

export function behaviourScript(config: BehaviourConfig) {
  return [
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "import { createRequire } from 'node:module';",
    'const config = ' + JSON.stringify(config) + ';',
    'const fallback = { passed: false, reason: "The behaviour harness failed." };',
    '(' + behaviourHarness.toString() + ')(config, { fs, path, createRequire }).then(',
    '  (result) => process.stdout.write(JSON.stringify(result)),',
    '  () => process.stdout.write(JSON.stringify(fallback)),',
    ');',
    '',
  ].join('\n');
}

export async function runBehaviourTests(
  sandbox: Sandbox,
  config: Omit<BehaviourConfig, 'cwd'>,
): Promise<BehaviourResult> {
  const scratch = join(sandbox.cwd, '.cache', 'pravah-tmp');
  const script = join(scratch, 'pravah-behaviour.mjs');
  try {
    await mkdir(scratch, { recursive: true });
    await writeFile(script, behaviourScript({ ...config, cwd: sandbox.cwd }), 'utf8');
    const result = await sandboxCommand(
      sandbox,
      sandbox.container ? 'node' : process.execPath,
      [script],
      {},
      true,
    );
    if (result.code !== 0 || result.stopped)
      return { passed: false, reason: 'Independent behaviour tests could not run.' };
    return resultSchema.parse(JSON.parse(result.stdout));
  } catch {
    return { passed: false, reason: 'Independent behaviour tests could not run.' };
  }
}
