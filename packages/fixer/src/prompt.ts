import { readFile } from 'node:fs/promises';
import type { Snapshot } from '@pravah/verifier';
import type { FixCheck } from './config.js';

export async function buildPrompt(
  check: FixCheck,
  findings: Snapshot['findings'],
) {
  const template = await readFile(
    new URL('../prompts/' + check + '.md', import.meta.url),
    'utf8',
  );
  // Coordinates are sufficient. Never transfer snippets, raw model text, or values.
  const evidence = findings
    .filter((finding) => finding.checkId === check)
    .flatMap((finding) => finding.evidence)
    .slice(0, 30)
    .filter(
      ({ file, line }) =>
        /^[A-Za-z0-9_./()[\]@ -]{1,220}$/.test(file) &&
        !file.startsWith('/') &&
        !file.split('/').includes('..') &&
        Number.isSafeInteger(line) &&
        line > 0,
    )
    .map(({ file, line }) => ({
      file: file.replace(
        /(?:gh[pousr]_[A-Za-z0-9]+|github_pat_[A-Za-z0-9_]+|sk-[A-Za-z0-9_-]{10,})/gi,
        '[redacted]',
      ),
      line,
    }));
  return template.replace(
    '{{evidence}}',
    JSON.stringify({ check, locations: evidence }, null, 2),
  );
}
