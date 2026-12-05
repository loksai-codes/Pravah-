import { z } from 'zod';

export const evidenceSchema = z.object({
  file: z.string().min(1),
  line: z.number().int().positive(),
  snippet: z.string().min(1).max(160),
});

const source = evidenceSchema.extend({
  kind: z.literal('source'),
  framework: z.enum(['next-app', 'next-action', 'next-pages', 'express']),
  method: z.enum([
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'HEAD',
    'OPTIONS',
    'ANY',
  ]),
  path: z.string().nullable(),
  handler: z.string().nullable(),
  fields: z.array(z.string()),
});

const model = evidenceSchema.extend({
  kind: z.literal('store'),
  name: z.string(),
  fields: z.array(
    evidenceSchema.extend({
      name: z.string(),
      type: z.string(),
      fieldKind: z.string(),
      required: z.boolean(),
      list: z.boolean(),
      relation: z
        .object({
          model: z.string(),
          name: z.string().optional(),
          fromFields: z.array(z.string()),
          toFields: z.array(z.string()),
        })
        .optional(),
    }),
  ),
});

const write = evidenceSchema.extend({
  kind: z.literal('store'),
  model: z.string(),
  operation: z.enum(['create', 'update', 'upsert', 'delete', 'deleteMany']),
  fields: z.array(z.string()),
  filterFields: z.array(z.string()),
});

const sink = evidenceSchema.extend({
  kind: z.literal('sink'),
  category: z.enum(['logger', 'sdk', 'http']),
  service: z.string(),
  method: z.string(),
  references: z.array(z.string()),
});

const signal = z.object({
  present: z.boolean(),
  evidence: z.array(evidenceSchema),
});

export const inventorySchema = z.object({
  scannerVersion: z.string(),
  commitSha: z
    .string()
    .regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/)
    .nullable(),
  models: z.array(model),
  routes: z.array(source),
  writes: z.array(write),
  sinks: z.array(sink),
  deletePaths: z.array(
    z.object({
      model: z.string(),
      present: z.boolean(),
      evidence: z.array(evidenceSchema),
    }),
  ),
  signals: z.object({ logRetention: signal, incidentRunbook: signal }),
  diagnostics: z.array(evidenceSchema),
});

export type Evidence = z.infer<typeof evidenceSchema>;
export type Inventory = z.infer<typeof inventorySchema>;
export type RouteFact = z.infer<typeof source>;
export type StoreFact = z.infer<typeof write>;
export type SinkFact = z.infer<typeof sink>;
export type ModelFact = z.infer<typeof model>;
