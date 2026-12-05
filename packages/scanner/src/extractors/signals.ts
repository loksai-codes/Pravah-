import { Node, SyntaxKind } from 'ts-morph';
import type { Evidence } from '../schema.js';
import { at, evidence, FileAnalysis, key } from './ast.js';

const retentionKeys = new Set([
  'retentionindays',
  'retentiondays',
  'logretentiondays',
  'logretentionindays',
  'logretention',
  'expirationindays',
]);

export function retentionInCode(analysis: FileAnalysis): Evidence[] {
  const facts: Evidence[] = [];
  const file = analysis.file.getFilePath();
  const logContext =
    /(?:log|cloudwatch)/i.test(file) ||
    analysis.file
      .getImportDeclarations()
      .some((entry) =>
        /(?:winston|pino|aws-logs|cloudwatch|logrotate)/i.test(
          entry.getModuleSpecifierValue(),
        ),
      );
  for (const property of analysis.file.getDescendantsOfKind(
    SyntaxKind.PropertyAssignment,
  )) {
    const name = key(property.getNameNode());
    if (!name || !property.getInitializer()) continue;
    const namedRetention = retentionKeys.has(name.toLowerCase());
    const parent = property.getParent();
    const explicitlyLogging =
      Node.isObjectLiteralExpression(parent) &&
      parent
        .getProperties()
        .some(
          (item) =>
            Node.isPropertyAssignment(item) &&
            ['logGroupName', 'logDriver', 'logRetention'].includes(
              key(item.getNameNode()) ?? '',
            ),
        );
    const rotation = ['maxFiles', 'maxAge', 'maxBackupFiles'].includes(name);
    if (
      (!namedRetention && !rotation) ||
      (!logContext && !explicitlyLogging && !/^log/i.test(name))
    )
      continue;
    facts.push(at(property, `Log retention setting ${name}`));
  }
  return facts;
}

export function fileSignals(
  file: string,
  content: string,
): { retention: Evidence[]; runbook: Evidence[] } {
  const retention: Evidence[] = [];
  const runbook: Evidence[] = [];
  if (
    /\.json$/i.test(file) &&
    /^\s*{\s*"scannerVersion"\s*:/.test(content) &&
    /"deletePaths"\s*:/.test(content)
  )
    return { retention, runbook };
  const documentation =
    /\.md(?:own|x)?$/i.test(file) ||
    /(?:^|\/)docs\/.*\.(?:txt|rst|adoc)$/i.test(file);
  const config =
    /\.(?:ya?ml|json|tf|conf|toml)$/i.test(file) ||
    /(^|\/)logrotate(?:\.d\/|$)/i.test(file);
  const logging =
    /log|cloudwatch/i.test(file) ||
    /(?:AWS::Logs::LogGroup|aws_cloudwatch_log_group|logrotate|winston|pino)/i.test(
      content,
    );
  const runbookName =
    /(?:^|\/)(?:incident|breach|security-incident)[-_ ](?:response|runbook|plan|procedure)/i.test(
      file,
    );
  let markdownFence = false;
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    if (documentation && /^\s*(?:```|~~~)/.test(line))
      markdownFence = !markdownFence;
    if (
      documentation &&
      !markdownFence &&
      ((runbookName && /^\s*#{1,6}\s+\S/.test(line)) ||
        /^(?:\s*#{1,6}\s+)?(?:security\s+)?(?:incident|breach)\s+(?:response|runbook|plan|procedure)\s*$/i.test(
          line,
        ) ||
        /^\s*#{1,6}\s+(?=.*\b(?:incident|breach)\b)(?=.*\b(?:response|runbook|plan|procedure)\b)/i.test(
          line,
        ))
    ) {
      runbook.push(
        evidence(file, index + 1, 'Incident or breach response heading'),
      );
      break;
    }
    if (!config || /^\s*(?:\/\/|#)/.test(line)) continue;
    const explicitlyLog =
      /^\s*["']?log[_-]?retention(?:[_-]?(?:in[_-]?)?days)?["']?\s*[:=]/i.test(
        line,
      );
    const retentionSetting =
      /^\s*["']?(?:retention(?:[_-]?(?:in[_-]?)?days)?|max[_-]?files|max[_-]?age)["']?\s*[:=]/i.test(
        line,
      );
    const rotation = /logrotate/i.test(file) && /^\s*rotate\s+\d+/.test(line);
    if (explicitlyLog || (logging && retentionSetting) || rotation) {
      retention.push(evidence(file, index + 1, 'Log retention configuration'));
    }
  }
  return { retention, runbook };
}
