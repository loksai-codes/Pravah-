import { describe, expect, it, vi } from 'vitest';
import type { Inventory } from '@pravah/scanner';
import { redactPrismaContext } from './context.js';
import { classifyField, classifyInventory, type Category } from './index.js';

const { parse } = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock('openai', () => ({
  default: class {
    responses = { parse };
  },
}));
vi.mock('openai/helpers/zod', () => ({ zodTextFormat: () => ({}) }));

describe('field classification', () => {
  it.each([
    ['email', 'String', 'User', 'contact'],
    ['billing_address', 'String', 'Order', 'contact'],
    ['name', 'String', 'Customer', 'contact'],
    ['panNumber', 'String', 'User', 'government_id'],
    ['aadhaar_id', 'String', 'User', 'government_id'],
    ['iban', 'String', 'User', 'financial'],
    ['creditCardNumber', 'String', 'User', 'financial'],
    ['ip_address', 'String', 'AccessLog', 'location'],
    ['latitude', 'Float', 'Address', 'location'],
    ['diagnosis', 'String', 'Patient', 'health'],
    ['dateOfBirth', 'DateTime', 'User', 'age_or_child'],
    ['age', 'Int', 'User', 'age_or_child'],
    ['hashed_password', 'String', 'User', 'credentials'],
    ['passwordHash', 'String', 'User', 'credentials'],
    ['sessionHash', 'String', 'User', 'credentials'],
    ['id', 'String', 'User', 'none'],
    ['orderId', 'String', 'Order', 'none'],
    ['userId', 'String', 'Order', 'none'],
    ['productName', 'String', 'Product', 'none'],
  ] satisfies [string, string, string, Category][])(
    'classifies %s (%s on %s) as %s',
    (name, type, model, category) => {
      const label = classifyField({ name, type, model });
      expect(label.category).toBe(category);
      expect(label.confidence).toBeGreaterThanOrEqual(0.7);
      expect(label.reason).not.toBe('');
    },
  );

  it('keeps ambiguous identifiers and unusual types below the review threshold', () => {
    expect(
      classifyField({ name: 'ref_code', type: 'String', model: 'Order' })
        .confidence,
    ).toBeLessThan(0.7);
    expect(
      classifyField({ name: 'age', type: 'Boolean', model: 'User' }).confidence,
    ).toBeLessThan(0.7);
    expect(
      classifyField({ name: 'name', type: 'String', model: 'Product' })
        .category,
    ).toBe('none');
  });

  it('limits schema context to three lines and removes values and comments', () => {
    const context = redactPrismaContext(
      [
        '  other String @default("synthetic-secret") // given name',
        '  refCode String @default("fake-value")',
        '  amount Int @default(987654)',
      ],
      { name: 'refCode', type: 'String', model: 'Order' },
    );
    expect(context).toHaveLength(3);
    expect(context.join(' ')).not.toMatch(
      /given name|synthetic-secret|fake-value|987654|amount|other/,
    );
    expect(context[1]).toContain('refCode String @default');
  });
});

const inventory: Inventory = {
  scannerVersion: 'test',
  commitSha: null,
  models: [
    {
      kind: 'store',
      name: 'Order',
      file: 'missing.prisma',
      line: 1,
      snippet: 'model',
      fields: [
        {
          name: 'refCode',
          type: 'String',
          fieldKind: 'scalar',
          required: true,
          list: false,
          file: 'missing.prisma',
          line: 2,
          snippet: 'field',
        },
        {
          name: 'email',
          type: 'String',
          fieldKind: 'scalar',
          required: true,
          list: false,
          file: 'missing.prisma',
          line: 3,
          snippet: 'field',
        },
      ],
    },
  ],
  routes: [],
  writes: [],
  reads: [],
  sinks: [],
  deletePaths: [],
  diagnostics: [],
  signals: {
    logRetention: { present: false, evidence: [] },
    incidentRunbook: { present: false, evidence: [] },
  },
};

it('fallback uses rules without a key and does not call the provider', async () => {
  parse.mockClear();
  const fields = await classifyInventory(inventory, {
    repoPath: '.',
    env: { PRAVAH_LLM: '1', PRAVAH_CLASSIFIER_MODEL: 'test' },
  });
  expect(fields.every((field) => field.strategy === 'rules')).toBe(true);
  expect(parse).not.toHaveBeenCalled();
});

it('validates and caches the optional response by hash, with no network', async () => {
  parse
    .mockReset()
    .mockResolvedValue({
      output_parsed: {
        category: 'contact',
        confidence: 0.81,
        reason: 'Test classification.',
      },
    });
  const options = {
    repoPath: '.',
    env: {
      PRAVAH_LLM: '1',
      PRAVAH_CLASSIFIER_MODEL: 'mock-cache',
      OPENAI_API_KEY: 'mock',
    },
  };
  const fields = await classifyInventory(inventory, options);
  expect(fields.map((field) => field.strategy)).toEqual(['llm', 'rules']);
  expect(await classifyInventory(inventory, options)).toEqual(fields);
  expect(parse).toHaveBeenCalledTimes(1);
  const [request] = parse.mock.calls[0];
  expect(request.store).toBe(false);
  expect(JSON.parse(request.input)).toEqual({
    field: 'refCode',
    type: 'String',
    model: 'Order',
    context: ['', '', ''],
  });
});

it('rejects out-of-schema model answers and keeps the deterministic label', async () => {
  parse
    .mockReset()
    .mockResolvedValue({
      output_parsed: { category: 'imaginary', confidence: 3 },
    });
  const fields = await classifyInventory(inventory, {
    repoPath: '.',
    env: {
      PRAVAH_LLM: '1',
      PRAVAH_CLASSIFIER_MODEL: 'mock-invalid',
      OPENAI_API_KEY: 'mock',
    },
  });
  expect(fields[0].strategy).toBe('rules');
});
