#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { Command, Option } from 'commander';
import { scanRepo, scannerVersion } from '@pravah/scanner';
import { checkRepo, renderReport, type ReportFormat } from '@pravah/checks';
import { fixCheckSchema, fixRepo, type FixCheck } from '@pravah/fixer';

const cli = new Command()
  .name('pravah')
  .description(
    'Extract privacy facts, check readiness, and prepare local fixes.',
  )
  .version(scannerVersion);

cli
  .command('scan')
  .description('Write a raw fact inventory.')
  .argument('<repoPath>', 'Repository directory')
  .requiredOption('--out <file>', 'Inventory JSON output file')
  .action(async (repoPath: string, { out }: { out: string }) => {
    await writeFile(
      out,
      JSON.stringify(await scanRepo(repoPath), null, 2) + '\n',
      'utf8',
    );
  });

cli
  .command('check')
  .description('Scan and report privacy engineering observations.')
  .argument('<repoPath>', 'Repository directory')
  .addOption(
    new Option('--format <format>', 'Report format')
      .choices(['json', 'md', 'html'])
      .default('md'),
  )
  .option('--out <file>', 'Report output file (default: stdout)')
  .action(
    async (
      repoPath: string,
      options: { format: ReportFormat; out?: string },
    ) => {
      const output = renderReport(await checkRepo(repoPath), options.format);
      if (options.out) await writeFile(options.out, output, 'utf8');
      else process.stdout.write(output);
    },
  );

cli
  .command('fix')
  .description('Create and verify a local privacy fix branch.')
  .argument('<repoPath>', 'Root of the committed target Git repository')
  .addOption(
    new Option('--check <id>', 'Auto-fixable check')
      .choices(fixCheckSchema.options)
      .makeOptionMandatory(),
  )
  .option('--log <file>', 'Fix attempts JSONL path')
  .action(
    async (
      repoPath: string,
      { check, log }: { check: FixCheck; log?: string },
    ) => {
      const result = await fixRepo(repoPath, { check, logPath: log });
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (!result.verified) process.exitCode = 1;
    },
  );

try {
  await cli.parseAsync();
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : 'Pravah could not complete the command.',
  );
  process.exitCode = 1;
}
