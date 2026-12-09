import { resolve } from 'node:path';
import { maxResultBytes, maxStoredEdges, scanResult } from '@pravah/api';
import { checkRepo } from '@pravah/checks';
import { expect, it } from 'vitest';
import { boundedScanResult } from './index.js';

it('retains finding evidence and coverage when a large graph must be truncated', async () => {
  const report = await checkRepo(resolve(import.meta.dirname, '../../demo/chaicart'), { env: {} });
  const edge = report.graph.edges[0];
  const finding = report.findings[0];
  expect(edge).toBeDefined();
  expect(finding).toBeDefined();
  report.graph.edges = Array.from({ length: 31_368 }, (_, i) => ({
    ...edge, id: String(i), evidence: i === 31_367 ? finding.evidence : [],
  }));
  const result = boundedScanResult(report, 'a'.repeat(40));
  expect(scanResult.safeParse(result).success).toBe(true);
  expect(result.edges.length).toBeLessThanOrEqual(maxStoredEdges);
  expect(result.graphTruncated).toBe(true);
  expect(result.edges[0]).toMatchObject({ risky: true, file: finding.file, line: finding.line });
  expect(result.coverage.checks).toHaveLength(8);
  expect(Buffer.byteLength(JSON.stringify({ status: 'scan', report: result }))).toBeLessThanOrEqual(maxResultBytes);
});
