import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { inventorySchema, scanRepo } from './index.js';

const fixture = fileURLToPath(
  new URL('./extractors/__fixtures__/sample/', import.meta.url),
);
const demo = fileURLToPath(new URL('../../../demo/chaicart/', import.meta.url));
const sample = scanRepo(fixture);

describe('scanner extractors', () => {
  it('parses Prisma fields and relations with their original positions', async () => {
    const { models, diagnostics } = await sample;
    expect(diagnostics).toEqual([]);
    expect(models.map((model) => model.name)).toEqual([
      'User',
      'Profile',
      'Tenant',
    ]);
    expect(models[0].fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'email',
          required: false,
          type: 'String',
          line: 9,
          file: 'prisma/schema.prisma',
        }),
      ]),
    );
    expect(models[1].fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'user',
          relation: expect.objectContaining({
            model: 'User',
            fromFields: ['userId'],
            toFields: ['id'],
          }),
        }),
      ]),
    );
  });

  it('finds App Router, pages/api, server action and Express request fields', async () => {
    const { routes } = await sample;
    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          framework: 'next-app',
          method: 'PATCH',
          path: '/api/users/[id]',
          fields: ['email', 'profile', 'profile.name'],
        }),
        expect.objectContaining({
          framework: 'next-pages',
          method: 'POST',
          path: '/api/users',
          fields: ['email'],
        }),
        expect.objectContaining({
          framework: 'next-action',
          method: 'POST',
          path: '/account',
          fields: ['email', 'phone'],
        }),
        expect.objectContaining({
          framework: 'express',
          method: 'POST',
          path: '/profile',
          fields: ['email'],
        }),
      ]),
    );
    expect(
      routes.some(
        (route) =>
          route.path === '/unrelated' || route.fields.includes('ignored'),
      ),
    ).toBe(false);
  });

  it('records Prisma writes and filters without treating arbitrary methods as delete paths', async () => {
    const { writes, deletePaths } = await sample;
    expect(writes).toEqual([
      expect.objectContaining({
        model: 'User',
        operation: 'upsert',
        fields: ['email'],
        filterFields: ['id'],
      }),
      expect.objectContaining({
        model: 'Profile',
        operation: 'deleteMany',
        fields: [],
        filterFields: ['userId'],
      }),
    ]);
    expect(deletePaths).toEqual([
      { model: 'User', present: false, evidence: [] },
      {
        model: 'Profile',
        present: true,
        evidence: [expect.objectContaining({ line: expect.any(Number) })],
      },
      { model: 'Tenant', present: false, evidence: [] },
    ]);
  });

  it('traces aliased logger, SDK and HTTP arguments through assignments and spreads', async () => {
    const { sinks } = await sample;
    expect(sinks).toHaveLength(4);
    expect(sinks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          service: 'winston',
          method: 'info',
          references: expect.arrayContaining([
            'email',
            'contact',
            'nickname',
            'body.profile.name',
          ]),
        }),
        expect.objectContaining({
          service: 'resend',
          method: 'send',
          references: expect.arrayContaining(['body.email']),
        }),
        expect.objectContaining({
          service: 'axios',
          method: 'post',
          references: expect.arrayContaining(['email']),
        }),
        expect.objectContaining({
          service: 'fetch',
          references: expect.arrayContaining(['email', 'nickname']),
        }),
      ]),
    );
    expect(
      sinks.find((sink) => sink.service === 'winston')?.references,
    ).not.toContain('old');
  });

  it('finds log retention and incident response evidence at the original lines', async () => {
    const { signals } = await sample;
    expect(signals.logRetention).toEqual({
      present: true,
      evidence: [expect.objectContaining({ file: 'infra/logs.ts', line: 1 })],
    });
    expect(signals.incidentRunbook).toEqual({
      present: true,
      evidence: [
        expect.objectContaining({ file: 'docs/incident-response.md', line: 1 }),
      ],
    });
  });
});

it('extracts the raw facts behind all eight ChaiCart fixtures in under ten seconds', async () => {
  const start = performance.now();
  const inventory = await scanRepo(demo);
  expect(performance.now() - start).toBeLessThan(10_000);
  expect(inventorySchema.safeParse(inventory).success).toBe(true);
  expect(inventory.diagnostics).toEqual([]);
  expect(inventory.commitSha).toBe(
    execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: demo,
      encoding: 'utf8',
    }).trim(),
  );

  expect(inventory.sinks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        service: 'winston',
        references: expect.arrayContaining(['user.phone', 'address', 'line1']),
      }),
      expect.objectContaining({
        service: 'analytics',
        references: expect.arrayContaining(['user.email', 'user.phone']),
      }),
    ]),
  );
  const user = inventory.models.find((model) => model.name === 'User');
  expect(user?.fields.map((field) => field.name)).toEqual([
    'id',
    'name',
    'email',
    'phone',
    'dateOfBirth',
    'panNumber',
    'sessionHash',
    'addresses',
    'orders',
  ]);
  expect(inventory.routes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        framework: 'next-action',
        method: 'POST',
        path: '/signup',
        fields: expect.arrayContaining([
          'name',
          'email',
          'phone',
          'dateOfBirth',
          'panNumber',
        ]),
      }),
    ]),
  );
  expect(
    inventory.routes.some(
      (route) =>
        route.method === 'DELETE' || /export|consent/i.test(route.path ?? ''),
    ),
  ).toBe(false);
  expect(inventory.writes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        model: 'User',
        operation: 'create',
        fields: expect.arrayContaining([
          'name',
          'email',
          'phone',
          'dateOfBirth',
          'panNumber',
        ]),
      }),
      expect.objectContaining({
        model: 'Address',
        operation: 'create',
        fields: expect.arrayContaining(['line1', 'city', 'postalCode']),
      }),
    ]),
  );
  const signupFields =
    inventory.writes.find((write) => write.model === 'User')?.fields ?? [];
  expect(signupFields.some((field) => /consent|purpose/i.test(field))).toBe(
    false,
  );
  expect(inventory.deletePaths).toContainEqual({
    model: 'User',
    present: false,
    evidence: [],
  });
  expect(inventory.signals).toEqual({
    logRetention: { present: false, evidence: [] },
    incidentRunbook: { present: false, evidence: [] },
  });
}, 12_000);

it('handles FormData, Pino, console, direct Axios, and parse diagnostics', async () => {
  const target = fileURLToPath(
    new URL('./extractors/__fixtures__/additional/', import.meta.url),
  );
  const inventory = await scanRepo(target);
  expect(inventory.models).toEqual([]);
  expect(inventory.diagnostics).toEqual([
    expect.objectContaining({ file: 'prisma/schema.prisma', line: 1 }),
  ]);
  expect(inventory.routes).toEqual([
    expect.objectContaining({
      method: 'POST',
      path: '/api/upload',
      fields: ['attachments', 'phone'],
    }),
  ]);
  expect(inventory.sinks).toHaveLength(4);
  expect(inventory.sinks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        service: 'pino',
        references: expect.arrayContaining(['input.phone']),
      }),
      expect.objectContaining({
        service: 'console',
        references: expect.arrayContaining(['input.email']),
      }),
      expect.objectContaining({
        service: 'axios',
        method: 'request',
        references: expect.arrayContaining(['input.phone']),
      }),
      expect.objectContaining({
        service: 'analytics',
        method: 'track',
        references: expect.arrayContaining(['input.email']),
      }),
    ]),
  );
  expect(inventory.signals.logRetention).toEqual({
    present: true,
    evidence: [
      expect.objectContaining({ file: 'logrotate.d/service', line: 2 }),
    ],
  });
  expect(inventory.signals.incidentRunbook.present).toBe(false);
});
