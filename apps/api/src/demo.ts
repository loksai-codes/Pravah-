import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const demoJobId = z.string().regex(/^[a-z0-9]{15,40}$/);
export const maxResultBytes = 256 * 1024;
export const maxStoredEdges = 300;
export const maxStoredFields = 500;
export const claimMs = 10 * 60_000;
export const runMs = 20 * 60_000;
export const jobKind = z.enum(['scan', 'fix']);
const text = z.string().min(1).max(500);
const hash = z.string().regex(/^[a-f0-9]{40}$/);
const position = z.number().int().positive();
const evidence = z.object({ file: text, line: position });
const checkId = z.string().regex(/^PV-0[1-8]$/);
export const scanCoverage = z.object({
  scannerVersion: text,
  checks: z.array(z.object({ id: checkId, status: z.enum(['open', 'closed', 'not_applicable']) }))
    .length(8).refine((checks) => new Set(checks.map(({ id }) => id)).size === 8),
  diagnostics: z.number().int().nonnegative(),
});
export const fixFailureCode = z.enum(['stale-base', 'unsupported-pattern']);
export const scanResult = z.object({
  commitSha: hash,
  score: z.number().min(0).max(1).nullable(),
  coverage: scanCoverage.optional(),
  graphTruncated: z.boolean().optional(),
  nodes: z.array(z.object({ id: text, kind: z.enum(['source', 'store', 'sink']), label: text })).max(1000),
  fields: z.array(z.object({ model: text, field: text, category: text, confidence: z.number().min(0).max(1) })).max(1000),
  edges: z.array(z.object({
    fromNode: text, toNode: text, field: text, kind: z.enum(['source', 'store', 'sink']),
    file: text.optional(), line: position.optional(), risky: z.boolean(),
  })).max(1000),
  findings: z.array(evidence.extend({
    checkId, severity: text, explanation: text, evidence: z.array(evidence).max(100),
  })).max(8),
});
export const jobResult = z.discriminatedUnion('status', [
  z.object({ status: z.literal('failed'), failureCode: fixFailureCode.optional() }),
  z.object({ status: z.literal('scan'), report: scanResult }),
  z.object({ status: z.literal('fix') }),
]);
export const publication = z.object({
  commit: hash, base: text, baseCommit: hash, model: text.nullable(), engine: z.enum(['deterministic', 'ai']),
  effort: z.enum(['medium', 'high']).nullable(),
  // Pravah-owned behaviour tests for erasure, export and consent fixes. Absent means they did not run.
  behaviour: z.object({ passed: z.boolean(), reason: text }).nullable().optional(),
});
export const behaviourGatedChecks = ['PV-02', 'PV-03', 'PV-04'];
export const behaviourNotRun = 'Independent behaviour tests did not run for this fix.';
/** The reason a fix must stay a draft for human review, or null when it may be marked verified. */
export function fixReviewReason(checkId: string, behaviour: { passed: boolean; reason: string } | null | undefined) {
  if (!behaviourGatedChecks.includes(checkId)) return null;
  if (!behaviour) return behaviourNotRun;
  return behaviour.passed ? null : behaviour.reason;
}
export function demoToken(secret: string, purpose: 'claim' | 'publish' | 'result', kind: string, id: string) {
  return createHmac('sha256', secret).update(['v2', purpose, kind, id].join(':')).digest('hex');
}

export function validBearer(header: string | null, secret: string | undefined) {
  if (!header || !secret || secret.length < 32 || header.length !== secret.length + 7) return false;
  const supplied = Buffer.from(header);
  const expected = Buffer.from('Bearer ' + secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
