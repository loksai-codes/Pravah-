import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';
import type { Evidence } from '@pravah/scanner';
import type { CheckContext } from './context.js';
import { evaluate as pv01 } from './evaluators/pv-01.js';
import { evaluate as pv02 } from './evaluators/pv-02.js';
import { evaluate as pv03 } from './evaluators/pv-03.js';
import { evaluate as pv04 } from './evaluators/pv-04.js';
import { evaluate as pv05 } from './evaluators/pv-05.js';
import { evaluate as pv06 } from './evaluators/pv-06.js';
import { evaluate as pv07 } from './evaluators/pv-07.js';
import { evaluate as pv08 } from './evaluators/pv-08.js';

export const disclaimer = 'Engineering readiness evidence. Not legal advice.';
const metadata = z
  .object({
    id: z.enum([
      'PV-01',
      'PV-02',
      'PV-03',
      'PV-04',
      'PV-05',
      'PV-06',
      'PV-07',
      'PV-08',
    ]),
    title: z.string().min(1),
    description: z.string().min(1),
    duty: z.string().min(1),
    severity: z.enum(['high', 'medium', 'low']),
    autoFixable: z.boolean(),
    remediation: z.enum(['code', 'human', 'template']),
  })
  .refine((entry) => entry.autoFixable === (entry.remediation === 'code'), {
    message: 'Auto-fix eligibility must match the remediation type.',
  });

export type CheckMetadata = z.infer<typeof metadata>;
export interface Assessment {
  applicable: boolean;
  observation?: { evidence: Evidence[]; explanation: string };
}
export interface Finding {
  checkId: CheckMetadata['id'];
  severity: CheckMetadata['severity'];
  file: string;
  line: number;
  evidence: Evidence[];
  explanation: string;
  disclaimer: string;
}
export interface CheckResult extends CheckMetadata {
  status: 'open' | 'closed' | 'not_applicable';
}

const definitions = [
  ['PV-01', 'pv-01-pii-in-logs', pv01],
  ['PV-02', 'pv-02-erasure', pv02],
  ['PV-03', 'pv-03-access-export', pv03],
  ['PV-04', 'pv-04-consent', pv04],
  ['PV-05', 'pv-05-processors', pv05],
  ['PV-06', 'pv-06-parental-consent', pv06],
  ['PV-07', 'pv-07-retention', pv07],
  ['PV-08', 'pv-08-runbook', pv08],
] satisfies readonly (readonly [
  CheckMetadata['id'],
  string,
  (context: CheckContext) => Assessment,
])[];
export const catalogue = definitions.map(([id, directory, evaluate]) => {
  const file = new URL('../' + directory + '/check.yaml', import.meta.url);
  const entry = metadata.parse(parse(readFileSync(file, 'utf8')));
  if (entry.id !== id)
    throw new Error('Check identifier does not match its catalogue entry.');
  return { entry, evaluate };
});
