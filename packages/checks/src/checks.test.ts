import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { classifyInventory } from '@pravah/classifier';
import { toReactFlow } from '@pravah/graph';
import { scanRepo, type Inventory } from '@pravah/scanner';
import { checkRepo, evaluateInventory, renderReport } from './index.js';

const demo = fileURLToPath(new URL('../../../demo/chaicart/', import.meta.url));
const fixed = fileURLToPath(new URL('./__fixtures__/fixed/', import.meta.url));
const ids = [
  'PV-01',
  'PV-02',
  'PV-03',
  'PV-04',
  'PV-05',
  'PV-06',
  'PV-07',
  'PV-08',
];

describe('privacy check integration', () => {
  it('reports exactly the eight planted ChaiCart issues with evidence', async () => {
    const report = await checkRepo(demo, { env: {} });
    expect(report.diagnostics).toEqual([]);
    expect(report.findings.map((finding) => finding.checkId)).toEqual(ids);
    expect(report.readiness).toEqual({ closed: 0, applicable: 8, score: 0 });
    for (const finding of report.findings) {
      expect(finding.file).not.toBe('');
      expect(finding.line).toBeGreaterThan(0);
      expect(finding.evidence).not.toHaveLength(0);
      expect(finding.explanation).toContain('relates to');
      expect(finding.disclaimer).toContain('Not legal advice');
    }
    expect(
      report.findings.find((finding) => finding.checkId === 'PV-05')
        ?.explanation,
    ).toContain('analytics');
    const flow = toReactFlow(report.graph);
    const node = new Map(
      flow.nodes.map((entry) => [entry.id, entry.data.label]),
    );
    expect(
      flow.edges.some(
        (edge) =>
          node.get(edge.source) === 'POST /signup' &&
          node.get(edge.target) === 'User.email',
      ),
    ).toBe(true);
    expect(
      flow.edges.some(
        (edge) =>
          node.get(edge.source) === 'User.phone' &&
          node.get(edge.target) === 'winston.info',
      ),
    ).toBe(true);
    expect(
      flow.edges.every(
        (edge) =>
          node.has(edge.source) &&
          node.has(edge.target) &&
          edge.data.evidence.length,
      ),
    ).toBe(true);
  }, 20_000);

  it('closes all eight checks on the fixed fixture', async () => {
    const report = await checkRepo(fixed, { env: {} });
    expect(report.diagnostics).toEqual([]);
    expect(report.findings).toEqual([]);
    expect(report.checks.map((check) => check.id)).toEqual(ids);
    expect(report.checks.every((check) => check.status === 'closed')).toBe(
      true,
    );
    expect(report.readiness).toEqual({ closed: 8, applicable: 8, score: 1 });
  }, 20_000);

  it('does not close route checks for a partial export or an unowned delete', async () => {
    const inventory = await scanRepo(fixed);
    const labels = await classifyInventory(inventory, {
      repoPath: fixed,
      env: {},
    });
    const modified: Inventory = {
      ...inventory,
      writes: inventory.writes.map((write) =>
        write.model === 'Address' && write.operation === 'deleteMany'
          ? { ...write, ownership: undefined }
          : write,
      ),
      reads: inventory.reads?.map((read) =>
        read.model === 'Address' ? { ...read, response: undefined } : read,
      ),
    };
    const report = evaluateInventory('fixed', modified, labels);
    expect(report.findings.map((finding) => finding.checkId)).toEqual([
      'PV-02',
      'PV-03',
    ]);
  }, 20_000);
});

it('flags a Resend recipient built by a helper behind a conditional client', async () => {
  const fixture = (name: string) =>
    fileURLToPath(new URL('./__fixtures__/' + name + '/', import.meta.url));
  const positive = await checkRepo(fixture('resend-recipient'), { env: {} });
  const finding = positive.findings.find(({ checkId }) => checkId === 'PV-05');
  expect(finding?.explanation).toContain('resend');
  expect(finding?.file).toBe('src/send.ts');
  const negative = await checkRepo(fixture('resend-subject-only'), { env: {} });
  expect(negative.findings.some(({ checkId }) => checkId === 'PV-05')).toBe(false);
  expect(negative.checks.find(({ id }) => id === 'PV-05')?.status).not.toBe('open');
}, 20_000);

it('renders JSON, Markdown and standalone HTML and escapes repository content', async () => {
  const report = await checkRepo(demo, { env: {} });
  report.repository = '<script>alert(1)</script>';
  const json = JSON.parse(renderReport(report, 'json'));
  expect(json.coverage.limitations.join(' ')).toContain('fixed list');
  expect(renderReport(report, 'md')).toContain('Not a compliance certificate.');
  expect(json.findings).toHaveLength(8);
  expect(renderReport(report, 'md')).toContain('## Human review');
  const html = renderReport(report, 'html');
  expect(html).toContain('Not a compliance certificate.');
  expect(html).toContain('<!doctype html>');
  expect(html).toContain('@media print');
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toContain('<script>');
  expect(html).toContain('Not legal advice');
}, 20_000);

it('allows an empty denominator when there are no applicable checks', async () => {
  const inventory = await scanRepo(fixed);
  const empty: Inventory = {
    ...inventory,
    models: [],
    routes: [],
    sinks: [],
    writes: [],
    reads: [],
    signals: {
      logRetention: { present: false, evidence: [] },
      incidentRunbook: { present: false, evidence: [] },
    },
  };
  const report = evaluateInventory('empty', empty, []);
  expect(report.readiness).toEqual({ closed: 0, applicable: 0, score: null });
  expect(
    report.checks.every((check) => check.status === 'not_applicable'),
  ).toBe(true);
}, 20_000);
