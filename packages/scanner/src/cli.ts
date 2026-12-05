#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { Command } from 'commander';
import { scanRepo, scannerVersion } from './index.js';

const cli = new Command()
  .name('pravah')
  .description('Extract personal-data inventory facts.')
  .version(scannerVersion);
cli
  .command('scan')
  .description('Scan a TypeScript repository and write an inventory.')
  .argument('<repoPath>', 'Repository directory')
  .requiredOption('--out <file>', 'Inventory JSON output file')
  .action(async (repoPath: string, options: { out: string }) => {
    const inventory = await scanRepo(repoPath);
    await writeFile(
      options.out,
      JSON.stringify(inventory, null, 2) + '\n',
      'utf8',
    );
  });

try {
  await cli.parseAsync();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'The scan failed.');
  process.exitCode = 1;
}
