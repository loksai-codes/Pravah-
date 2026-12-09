import { basename, resolve } from 'node:path';
import {
  classifyInventory,
  type ClassifiedField,
  type ClassifyOptions,
} from '@pravah/classifier';
import { buildFlowGraph, type FlowGraph } from '@pravah/graph';
import { scanRepo, type Evidence, type Inventory } from '@pravah/scanner';
import {
  catalogue,
  disclaimer,
  type CheckResult,
  type Finding,
} from './catalogue.js';

export interface HumanReview {
  checkId?: CheckResult['id'];
  task: string;
  evidence: Evidence[];
}
export interface ReadinessReport {
  repository: string;
  scannerVersion: string;
  commitSha: string | null;
  disclaimer: typeof disclaimer;
  readiness: { closed: number; applicable: number; score: number | null };
  checks: CheckResult[];
  findings: Finding[];
  humanReview: HumanReview[];
  classifications: ClassifiedField[];
  graph: FlowGraph;
  diagnostics: Evidence[];
}

function uniqueEvidence(items: Evidence[]) {
  return [
    ...new Map(
      items.map(({ file, line, snippet }) => [
        JSON.stringify([file, line, snippet]),
        { file, line, snippet },
      ]),
    ).values(),
  ];
}

export function evaluateInventory(
  repository: string,
  inventory: Inventory,
  classifications: ClassifiedField[],
): ReadinessReport {
  const graph = buildFlowGraph(inventory, classifications);
  const findings: Finding[] = [];
  const humanReview: HumanReview[] = [];
  const checks = catalogue.map(({ entry, evaluate }): CheckResult => {
    const { applicable, observation } = evaluate({ inventory, graph });
    if (observation && applicable) {
      const evidence = uniqueEvidence(observation.evidence);
      const first = evidence[0];
      if (first) {
        findings.push({
          checkId: entry.id,
          severity: entry.severity,
          file: first.file,
          line: first.line,
          evidence,
          explanation:
            observation.explanation +
            ' This observation relates to ' +
            entry.duty +
            '.',
          disclaimer,
        });
        humanReview.push({
          checkId: entry.id,
          task:
            entry.remediation === 'template'
              ? 'Draft an incident runbook from a template and have the response and notification procedure reviewed.'
              : observation.explanation,
          evidence,
        });
      }
    }
    return {
      ...entry,
      status: !applicable ? 'not_applicable' : observation ? 'open' : 'closed',
    };
  });
  const review = classifications.filter((field) => field.confidence < 0.7);
  if (review.length)
    humanReview.push({
      task:
        'Review ' + review.length + ' field labels with confidence below 0.70.',
      evidence: uniqueEvidence(review.map((field) => field.evidence)),
    });
  if (
    checks.some(
      (check) =>
        ['PV-02', 'PV-03'].includes(check.id) && check.status === 'closed',
    )
  ) {
    humanReview.push({
      task: 'Verify access controls, cross-user isolation, and linked-record coverage on the observed erasure or export paths.',
      evidence: [],
    });
  }
  const outbound = inventory.sinks.filter((sink) => sink.category === 'http');
  if (outbound.length)
    humanReview.push({
      task: 'Review outbound HTTP destinations and the data sent to them.',
      evidence: uniqueEvidence(outbound),
    });
  if (inventory.diagnostics.length)
    humanReview.push({
      task: 'Resolve scanner diagnostics before interpreting coverage.',
      evidence: inventory.diagnostics,
    });
  const applicable = checks.filter(
    (check) => check.status !== 'not_applicable',
  ).length;
  const closed = checks.filter((check) => check.status === 'closed').length;
  return {
    repository,
    scannerVersion: inventory.scannerVersion,
    commitSha: inventory.commitSha,
    disclaimer,
    readiness: {
      closed,
      applicable,
      score: applicable > 0 ? closed / applicable : null,
    },
    checks,
    findings,
    humanReview,
    classifications,
    graph,
    diagnostics: inventory.diagnostics,
  };
}

export async function checkRepo(
  repoPath: string,
  options: Pick<ClassifyOptions, 'env'> = {},
): Promise<ReadinessReport> {
  const inventory = await scanRepo(repoPath);
  const classifications = await classifyInventory(inventory, {
    repoPath,
    ...options,
  });
  return evaluateInventory(
    basename(resolve(repoPath)),
    inventory,
    classifications,
  );
}

export { renderReport, type ReportFormat } from './report.js';
export { coverageScope } from './coverage.js';
