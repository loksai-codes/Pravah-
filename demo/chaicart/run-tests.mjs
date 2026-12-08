import { readdir } from 'node:fs/promises';

// Load the fixture's root-level node:test files in this process so the
// Windows workspace sandbox does not need to spawn test workers.
const directory = new URL('./', import.meta.url);
const entries = await readdir(directory, { withFileTypes: true });
const tests = entries
  .filter((entry) => entry.isFile() && entry.name.endsWith('.test.mjs'))
  .map((entry) => entry.name)
  .sort();

for (const file of tests) {
  await import(new URL(encodeURIComponent(file), directory).href);
}
