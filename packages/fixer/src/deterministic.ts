import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { Node, Project, SyntaxKind, ts } from 'ts-morph';
import { scanRepo, type Inventory } from '@pravah/scanner';
import type { Snapshot } from '@pravah/verifier';
import type { FixCheck } from './config.js';
import {
  accountRoute,
  generatedTest,
  sqliteConsent,
  consentMigration,
  consentModel,
} from './templates.js';

export class UnsupportedPattern extends Error {
  constructor(detail: string) {
    super('Unsupported pattern: ' + detail);
  }
}

function requireShape(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new UnsupportedPattern(detail);
}

const sensitive =
  /^(?:email(?:address)?|phone(?:number)?|mobile(?:number)?|address(?:line[12])?|line[12]|street(?:address)?|shippingaddress|billingaddress|city|postalcode|postcode|pincode|zipcode|pan(?:number)?|aadhaar(?:number)?|aadhar(?:number)?|dob|dateofbirth|birthdate)$/i;
const fieldName = (value: string) => value.replace(/[_-]/g, '');
const helper = `export function redactPersonal(_value: unknown): string {
  return '[REDACTED]';
}

export function redactLogFields(fields: Record<string, unknown>, seen = new Set<object>()): Record<string, unknown> {
  if (seen.has(fields)) return {};
  const ancestors = new Set(seen).add(fields);
  const personal = ${sensitive};
  return Object.fromEntries(Object.entries(fields).map(([name, value]) => [
    name,
    personal.test(name.replace(/[_-]/g, '')) ? redactPersonal(value) :
      value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
        ? redactLogFields(value as Record<string, unknown>, ancestors)
        : value,
  ]));
}
`;
type Changes = Map<string, string>;

function tokens(text: string) {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    undefined,
    text,
  );
  const result: string[] = [];
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken)
    result.push(scanner.getTokenText());
  return JSON.stringify(result);
}

function namedImport(
  file: import('ts-morph').SourceFile,
  module: string,
  name: string,
) {
  return (
    file
      .getImportDeclaration(module)
      ?.getNamedImports()
      .some(
        (item) =>
          item.getName() === name && !item.getAliasNode() && !item.isTypeOnly(),
      ) && !file.getImportDeclaration(module)?.isTypeOnly()
  );
}

async function source(project: Project, root: string, file: string) {
  const path = resolve(root, file);
  requireShape(
    relative(root, path) === file ||
      relative(root, path).replaceAll('\\', '/') === file,
    'unrecognized source path',
  );
  return (
    project.getSourceFile(path) ??
    project.createSourceFile(path, await readFile(path, 'utf8'))
  );
}

async function redact(
  root: string,
  inventory: Inventory,
  findings: Snapshot['findings'],
  changes: Changes,
) {
  const relevant = findings
    .filter(({ checkId }) => checkId === 'PV-01')
    .flatMap(({ evidence }) => evidence);
  if (!relevant.length) return;
  const project = new Project({ useInMemoryFileSystem: true });
  const files = new Map<string, Set<number>>();
  for (const { file, line } of relevant) {
    const lines = files.get(file) ?? new Set();
    lines.add(line);
    files.set(file, lines);
  }
  for (const [file, lines] of files) {
    const sf = await source(project, root, file);
    requireShape(
      !sf
        .getDescendantsOfKind(SyntaxKind.Identifier)
        .some((id) =>
          ['redactPersonal', 'redactLogFields'].includes(id.getText()),
        ),
      'redaction helper name is already in use',
    );
    let wrapsObject = false;
    let wrapsScalar = false;
    for (const line of [...lines].sort((a, b) => b - a)) {
      const sinks = inventory.sinks.filter(
        (sink) =>
          sink.category === 'logger' &&
          sink.file === file &&
          sink.line === line,
      );
      requireShape(sinks.length === 1, 'ambiguous flagged logging call');
      const call = sf.getDescendantsOfKind(SyntaxKind.CallExpression).filter(
        (node) =>
          node.getStartLineNumber() === line &&
          Node.isPropertyAccessExpression(node.getExpression()) &&
          node
            .getExpression()
            .getText()
            .endsWith('.' + sinks[0].method),
      );
      requireShape(call.length === 1, 'flagged log call could not be located');
      let replacements = 0;
      function mask(node: Node) {
        if (
          Node.isStringLiteral(node) ||
          Node.isNoSubstitutionTemplateLiteral(node) ||
          Node.isNumericLiteral(node)
        )
          return;
        if (Node.isObjectLiteralExpression(node)) {
          for (const prop of [...node.getProperties()].reverse()) {
            requireShape(
              (Node.isPropertyAssignment(prop) ||
                Node.isShorthandPropertyAssignment(prop)) &&
                !Node.isComputedPropertyName(prop.getNameNode()) &&
                prop.getName() !== '__proto__',
              'dynamic log object',
            );
            const name = prop.getName();
            if (sensitive.test(fieldName(name))) {
              replacements++;
            } else if (Node.isPropertyAssignment(prop)) {
              mask(prop.getInitializerOrThrow());
            }
          }
          return;
        }
        if (Node.isIdentifier(node) || Node.isPropertyAccessExpression(node)) {
          if (
            sensitive.test(fieldName(node.getText().split('.').at(-1) ?? ''))
          ) {
            node.replaceWithText('redactPersonal(' + node.getText() + ')');
            replacements++;
            wrapsScalar = true;
          } else {
            const terminal = node.getText().split('.').at(-1);
            requireShape(
              !sinks[0].references.some(
                (ref) =>
                  ref.split('.').includes(terminal ?? '') &&
                  ref
                    .split('.')
                    .some((part) => sensitive.test(fieldName(part))),
              ),
              'indirect personal data in log argument',
            );
          }
          return;
        }
        throw new UnsupportedPattern('computed log argument');
      }
      for (const arg of [...call[0].getArguments()].reverse()) {
        const before = replacements;
        mask(arg);
        if (Node.isObjectLiteralExpression(arg) && replacements > before) {
          arg.replaceWithText('redactLogFields(' + arg.getText() + ')');
          wrapsObject = true;
        }
      }
      requireShape(replacements, 'no supported personal log arguments');
    }
    let specifier = relative(dirname(file), 'pravah-redaction').replaceAll(
      '\\',
      '/',
    );
    if (!specifier.startsWith('.')) specifier = './' + specifier;
    sf.addImportDeclaration({
      moduleSpecifier: specifier,
      namedImports: [
        ...(wrapsScalar ? ['redactPersonal'] : []),
        ...(wrapsObject ? ['redactLogFields'] : []),
      ],
    });
    changes.set(file, sf.getFullText());
  }
  changes.set('pravah-redaction.ts', helper);
  changes.set('pravah-redaction.test.mjs', generatedTest('redaction'));
}

const delegate = (name: string) => name[0].toLowerCase() + name.slice(1);
const identifier = /^[A-Za-z_$][\w$]*$/;

function accountModels(inventory: Inventory, check: 'PV-02' | 'PV-03') {
  const owner = inventory.models.find(({ name }) => name === 'User');
  requireShape(
    owner &&
      owner.fields.some(
        ({ name, type, required, list }) =>
          name === 'id' && type === 'String' && required && !list,
      ),
    'expected a String User.id',
  );
  const models = inventory.models.filter(({ name }) => name !== 'User');
  requireShape(
    models.every(
      (model) =>
        identifier.test(model.name) &&
        model.fields.some(
          ({ relation, required }) =>
            required &&
            relation?.model === 'User' &&
            relation.fromFields.join() === 'userId' &&
            relation.toFields.join() === 'id',
        ),
    ),
    'every related model must have an explicit required userId relation',
  );
  if (check === 'PV-02') {
    for (const model of inventory.models) {
      for (const { relation, required } of model.fields) {
        if (!relation?.fromFields.length) continue;
        const owned =
          model.name !== 'User' &&
          relation.model === 'User' &&
          relation.fromFields.join() === 'userId' &&
          relation.toFields.join() === 'id';
        requireShape(
          owned ||
            relation.onDelete === 'Restrict' ||
            relation.onDelete === 'NoAction' ||
            (!relation.onDelete && required),
          'a relation can change rows outside the account during erasure',
        );
      }
    }
  }
  const remaining = new Set(models.map(({ name }) => name));
  const order: string[] = [];
  while (remaining.size) {
    const leaf = [...remaining].find(
      (name) =>
        !models.some(
          (model) =>
            remaining.has(model.name) &&
            model.fields.some(
              ({ relation }) =>
                relation?.model === name && relation.fromFields.length,
            ),
        ),
    );
    requireShape(leaf, 'related models contain a deletion cycle');
    remaining.delete(leaf);
    order.push(leaf);
  }
  const credential =
    /(?:pass(?:word|phrase|code)|credential|session|secret|token|api.?key|private.?key|salt|recovery.?code|mfa|otp)/i;
  requireShape(
    check === 'PV-02' ||
      models.every((model) =>
        model.fields.every(({ name }) => !credential.test(name)),
      ),
    'related model may contain authentication material',
  );
  const fields = owner.fields.filter(
    ({ fieldKind, name }) => fieldKind === 'scalar' && !credential.test(name),
  );
  requireShape(
    fields.every(({ name }) => identifier.test(name)),
    'unsupported user export field',
  );
  return {
    models: order.map(delegate),
    fields: fields.map(({ name }) => name),
  };
}

async function account(
  root: string,
  inventory: Inventory,
  check: 'PV-02' | 'PV-03',
  changes: Changes,
) {
  const project = new Project({ useInMemoryFileSystem: true });
  const session = await source(project, root, 'lib/session.ts').catch(
    () => null,
  );
  const db = await source(project, root, 'lib/db.ts').catch(() => null);
  const getUser = session?.getFunction('getUser');
  requireShape(
    session &&
      getUser &&
      getUser.isExported() &&
      getUser.isAsync() &&
      namedImport(session, './db', 'prisma') &&
      Node.isStringLiteral(
        session.getVariableDeclaration('sessionCookie')?.getInitializer(),
      ),
    'expected a Prisma-backed session helper',
  );
  const prisma = db?.getVariableDeclaration('prisma');
  requireShape(
    db &&
      namedImport(db, '@prisma/client', 'PrismaClient') &&
      prisma?.getVariableStatement()?.isExported() &&
      ['new PrismaClient()', 'globalPrisma.prisma ?? new PrismaClient()'].some(
        (pattern) =>
          tokens(prisma.getInitializer()?.getText() ?? '') === tokens(pattern),
      ) &&
      (prisma.getInitializer()?.getKind() === SyntaxKind.NewExpression ||
        tokens(
          db
            .getVariableDeclaration('globalPrisma')
            ?.getInitializer()
            ?.getText() ?? '',
        ) ===
          tokens(
            'globalThis as typeof globalThis & { prisma?: PrismaClient }',
          )),
    'expected the standard Prisma client',
  );
  const lookup =
    'return prisma.user.findUnique({where:{sessionHash:hashSession(token)},select:{id:true},});';
  const body = tokens(getUser.getBodyOrThrow().getText());
  const next =
    getUser.getParameters().length === 0 &&
    namedImport(session, 'next/headers', 'cookies') &&
    body ===
      tokens(
        '{const token=(await cookies()).get(sessionCookie)?.value;if(!token)return null;' +
          lookup +
          '}',
      );
  const express =
    getUser.getParameters().length === 1 &&
    getUser.getParameters()[0].getName() === 'req' &&
    body ===
      tokens(
        "{const token=req.cookies?.[sessionCookie];if(typeof token!=='string'||!token)return null;" +
          lookup +
          '}',
      );
  requireShape(
    next || express,
    'expected a known cookie-session helper returning the Prisma User ID',
  );
  requireShape(
    tokens(session.getFunction('hashSession')?.getBody()?.getText() ?? '') ===
      tokens("{return createHash('sha256').update(token).digest('hex');}") &&
      namedImport(session, 'node:crypto', 'createHash'),
    'expected SHA-256 session lookup',
  );
  const { models, fields } = accountModels(inventory, check);
  const operation = check === 'PV-02' ? 'erase' : 'export';
  if (express) {
    const routers = [
      ...new Set(
        inventory.routes
          .filter((route) => route.framework === 'express')
          .map(({ file }) => file),
      ),
    ];
    requireShape(routers.length === 1, 'expected one Express router module');
    const router = await source(project, root, routers[0]);
    requireShape(
      router
        .getImportDeclaration('express')
        ?.getNamedImports()
        .some((name) => name.getText() === 'Router') &&
        router.getVariableDeclaration('router')?.getInitializer()?.getText() ===
          'Router()',
      'expected an existing Express Router() named router',
    );
    const destination = '/api/account/' + operation;
    requireShape(
      !inventory.routes.some(({ path }) => path === destination),
      'account endpoint already exists',
    );
    const target = 'lib/pravah-' + operation + '.ts';
    let specifier = relative(
      dirname(routers[0]),
      target.slice(0, -3),
    ).replaceAll('\\', '/');
    if (!specifier.startsWith('.')) specifier = './' + specifier;
    const handler = 'pravah' + (operation === 'erase' ? 'Erase' : 'Export');
    requireShape(
      !router
        .getDescendantsOfKind(SyntaxKind.Identifier)
        .some((id) => id.getText() === handler),
      'account handler name is in use',
    );
    router.addImportDeclaration({
      moduleSpecifier: specifier,
      namedImports: [
        {
          name: operation === 'erase' ? 'DELETE' : 'GET',
          alias: handler,
        },
      ],
    });
    router.addStatements(
      `router.${operation === 'erase' ? 'delete' : 'get'}('${destination}', ${handler});`,
    );
    changes.set(routers[0], router.getFullText());
    changes.set(target, accountRoute(operation, models, fields, true));
  } else {
    requireShape(
      inventory.routes.some(
        ({ framework }) =>
          framework === 'next-action' || framework === 'next-app',
      ),
      'no App Router routes',
    );
    changes.set(
      'app/api/account/' + operation + '/route.ts',
      accountRoute(operation, models, fields),
    );
  }
  changes.set(
    'pravah-' + operation + '.test.mjs',
    generatedTest(operation, models, express),
  );
}

async function consent(
  root: string,
  inventory: Inventory,
  findings: Snapshot['findings'],
  changes: Changes,
) {
  const evidence = findings
    .filter(({ checkId }) => checkId === 'PV-04')
    .flatMap(({ evidence }) => evidence);
  if (!evidence.length) return;
  const actionsFile = evidence[0].file;
  requireShape(
    evidence.every(({ file }) => file === actionsFile),
    'expected signup and checkout in one module',
  );
  const project = new Project({ useInMemoryFileSystem: true });
  const actions = await source(project, root, actionsFile);
  const express = inventory.routes.some(
    (route) =>
      route.framework === 'express' &&
      route.method === 'POST' &&
      route.handler === 'signup' &&
      route.file === actionsFile,
  );
  requireShape(
    express || actionsFile === 'app/actions.ts',
    'expected a known signup entry point',
  );
  const signup = express
    ? null
    : await source(project, root, 'app/signup/page.tsx');
  const prismaFile = 'prisma/schema.prisma';
  const schema = await readFile(join(root, prismaFile), 'utf8');
  const migrations = await readdir(join(root, 'prisma/migrations'), {
    withFileTypes: true,
  });
  requireShape(
    (
      await readFile(
        join(root, 'prisma/migrations/migration_lock.toml'),
        'utf8',
      )
    ).includes('"sqlite"'),
    'expected an existing SQLite migration history',
  );
  requireShape(
    migrations.some((entry) => entry.isDirectory()) &&
      migrations.every(
        (entry) => !entry.isDirectory() || entry.name < consentMigration,
      ),
    'SQLite migration order needs review',
  );
  requireShape(
    /provider\s*=\s*"sqlite"/.test(schema) &&
      !inventory.models.some(({ name }) => name === 'Consent') &&
      /model User\s*\{/.test(schema) &&
      /model Order\s*\{/.test(schema),
    'expected SQLite with no existing Consent model',
  );
  requireShape(
    inventory.models
      .find(({ name }) => name === 'User')
      ?.fields.some(
        ({ name, type, required, list }) =>
          name === 'id' && type === 'String' && required && !list,
      ),
    'expected a String User.id',
  );
  requireShape(
    inventory.models
      .find(({ name }) => name === 'Order')
      ?.fields.every(({ name }) => name !== 'purpose' && name !== 'consent'),
    'existing Order purpose needs review',
  );
  const signupFn = actions.getFunction('signup');
  const checkoutFn = actions.getFunction('checkout');
  const names = ['prisma.user.create', 'prisma.order.create'] as const;
  const calls = [signupFn, checkoutFn].map((fn, index) =>
    fn
      ?.getDescendantsOfKind(SyntaxKind.CallExpression)
      .filter((call) => call.getExpression().getText() === names[index]),
  );
  requireShape(
    calls.every((group) => group?.length === 1),
    'expected one signup and checkout create call',
  );
  const data = calls.map((group) => {
    const input = group?.[0].getArguments()[0];
    const property = Node.isObjectLiteralExpression(input)
      ? input.getProperty('data')
      : undefined;
    const value = Node.isPropertyAssignment(property)
      ? property.getInitializer()
      : undefined;
    requireShape(
      Node.isObjectLiteralExpression(input) &&
        input.getProperties().length === 1 &&
        Node.isObjectLiteralExpression(value) &&
        value
          .getProperties()
          .every(
            (prop) =>
              (Node.isPropertyAssignment(prop) ||
                Node.isShorthandPropertyAssignment(prop)) &&
              !Node.isComputedPropertyName(prop.getNameNode()),
          ),
      'expected a literal Prisma data argument',
    );
    return value;
  });
  const signupStatements = signupFn?.getStatements() ?? [];
  const parseInput = express ? 'req.body' : 'Object.fromEntries(formData)';
  const invalidSignup = express
    ? 'if (!result.success) { res.status(400).end(); return; }'
    : "if (!result.success) redirect('/signup?error=invalid');";
  requireShape(
    signupFn?.isAsync() &&
      tokens(signupStatements[0]?.getText() ?? '') ===
        tokens('const result = signupInput.safeParse(' + parseInput + ');') &&
      tokens(signupStatements[1]?.getText() ?? '') === tokens(invalidSignup) &&
      (!express ? namedImport(actions, 'next/navigation', 'redirect') : true) &&
      !data[0].getProperty('consent') &&
      !data[1].getProperty('purpose'),
    'expected guarded signup validation and literal checkout data',
  );
  if (signup) {
    const form = signup
      .getDescendantsOfKind(SyntaxKind.JsxOpeningElement)
      .filter(
        (node) =>
          node.getTagNameNode().getText() === 'form' &&
          node.getAttribute('action')?.getText() === 'action={signup}',
      );
    requireShape(
      form.length === 1 &&
        !signup
          .getDescendantsOfKind(SyntaxKind.JsxAttribute)
          .some(
            (attribute) =>
              attribute.getText() === 'name="consent"' ||
              attribute.getText() === "name='consent'",
          ),
      'expected a single signup form without an existing consent input',
    );
    const formNode = form[0].getParent();
    requireShape(Node.isJsxElement(formNode), 'unexpected form structure');
    const button = formNode
      .getJsxChildren()
      .find(
        (node) =>
          Node.isJsxElement(node) &&
          node.getOpeningElement().getTagNameNode().getText() === 'button',
      );
    requireShape(button, 'expected a signup submit button');
    signup.insertText(
      button.getStart(),
      '<label><input type="checkbox" name="consent" required /> I agree to the use of my details for account registration under notice version 1.</label>\n        ',
    );
    changes.set('app/signup/page.tsx', signup.getFullText());
  }
  const signupInput = actions
    .getVariableDeclaration('signupInput')
    ?.getInitializer();
  const input = Node.isCallExpression(signupInput)
    ? signupInput.getArguments()[0]
    : undefined;
  requireShape(
    namedImport(actions, 'zod', 'z') &&
      Node.isCallExpression(signupInput) &&
      signupInput.getExpression().getText() === 'z.object' &&
      Node.isObjectLiteralExpression(input) &&
      input
        .getProperties()
        .every(
          (prop) =>
            Node.isPropertyAssignment(prop) &&
            !Node.isComputedPropertyName(prop.getNameNode()),
        ) &&
      !input.getProperty('consent'),
    'expected literal signup validation',
  );
  data[1].addPropertyAssignment({
    name: 'purpose',
    initializer: "'order-fulfilment'",
  });
  data[0].addPropertyAssignment({
    name: 'consent',
    initializer:
      "{ create: { purpose: 'account-registration', noticeVersion: '1' } }",
  });
  input.addPropertyAssignment({
    name: 'consent',
    initializer: express ? 'z.literal(true)' : "z.literal('on')",
  });
  changes.set(actionsFile, actions.getFullText());
  changes.set(
    prismaFile,
    schema
      .replace(/model User\s*\{/, 'model User {\n  consent Consent[]')
      .replace(/model Order\s*\{/, 'model Order {\n  purpose String?')
      .trimEnd() +
      '\n\n' +
      consentModel,
  );
  changes.set(
    'prisma/migrations/' + consentMigration + '/migration.sql',
    sqliteConsent,
  );
  const exportPath = express
    ? 'lib/pravah-export.ts'
    : 'app/api/account/export/route.ts';
  const exportRoute = await readOptional(root, exportPath);
  if (exportRoute !== undefined) {
    const { models, fields } = accountModels(inventory, 'PV-03');
    const testPath = 'pravah-export.test.mjs';
    const exportTest = await readOptional(root, testPath);
    requireShape(
      exportRoute.replaceAll('\r\n', '\n') ===
        accountRoute('export', models, fields, express) &&
        exportTest?.replaceAll('\r\n', '\n') ===
          generatedTest('export', models, express),
      'existing export must be reviewed for Consent coverage',
    );
    const updated = [...models, 'consent'];
    changes.set(exportPath, accountRoute('export', updated, fields, express));
    changes.set(testPath, generatedTest('export', updated, express));
  }
  changes.set(
    'pravah-consent.test.mjs',
    generatedTest('consent', [], express, actionsFile),
  );
}

async function readOptional(root: string, file: string) {
  try {
    return await readFile(join(root, file), 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return undefined;
    throw error;
  }
}

export async function applyDeterministic(
  root: string,
  check: FixCheck,
  findings: Snapshot['findings'],
) {
  const inventory = await scanRepo(root);
  if (!findings.some((finding) => finding.checkId === check)) return false;
  const changes: Changes = new Map();
  try {
    if (check === 'PV-01') await redact(root, inventory, findings, changes);
    else if (check === 'PV-04')
      await consent(root, inventory, findings, changes);
    else await account(root, inventory, check, changes);
  } catch (error) {
    if (error instanceof UnsupportedPattern) throw error;
    throw new UnsupportedPattern(
      'required project files or declarations are missing',
    );
  }
  for (const file of changes.keys()) {
    if (
      [
        'app/actions.ts',
        'app/signup/page.tsx',
        'prisma/schema.prisma',
      ].includes(file) ||
      (check === 'PV-01' &&
        inventory.sinks.some((sink) => sink.file === file)) ||
      (['PV-02', 'PV-03'].includes(check) &&
        inventory.routes.some(
          (route) => route.framework === 'express' && route.file === file,
        )) ||
      (check === 'PV-04' &&
        ([
          'app/api/account/export/route.ts',
          'lib/pravah-export.ts',
          'pravah-export.test.mjs',
        ].includes(file) ||
          findings.some(
            (finding) =>
              finding.checkId === check &&
              finding.evidence.some((evidence) => evidence.file === file),
          )))
    )
      continue;
    const existing = await readOptional(root, file);
    requireShape(
      existing === undefined || existing === changes.get(file),
      'an output file already exists',
    );
  }
  for (const [file, content] of changes) {
    const path = join(root, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  }
  return true;
}
