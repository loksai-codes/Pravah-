import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import type { Field } from './rules.js';

const structural = new Set([
  'model',
  'view',
  'type',
  'String',
  'Int',
  'BigInt',
  'Float',
  'Decimal',
  'Boolean',
  'DateTime',
  'Json',
  'Bytes',
  'Unsupported',
  'id',
  'unique',
  'default',
  'relation',
  'updatedAt',
  'ignore',
  'map',
  'index',
  'fields',
  'references',
  'onDelete',
  'onUpdate',
]);

// Keep only Prisma declaration structure and the one field being classified.
export function redactPrismaContext(
  lines: readonly string[],
  field: Field,
): string[] {
  return Array.from({ length: 3 }, (_, index) => {
    const line = lines[index] ?? '';
    let quoted = false;
    let escaped = false;
    let safe = '';
    for (let at = 0; at < line.length; at++) {
      const char = line[at];
      if (quoted) {
        if (!escaped && char === '"') quoted = false;
        escaped = !escaped && char === '\\';
        continue;
      }
      if (char === '/' && line[at + 1] === '/') break;
      if (char === '"') {
        quoted = true;
        safe += '[redacted]';
      } else {
        safe += char;
      }
    }
    return safe
      .replace(/\[[^\]]*\]|[A-Za-z_]\w*|[^\s@?{}(),:[\]]+/g, (token) =>
        token === '[]' ||
        token === '[redacted]' ||
        structural.has(token) ||
        [field.name, field.type, field.model].includes(token)
          ? token
          : '[redacted]',
      )
      .trim()
      .slice(0, 180);
  });
}

export async function prismaContext(
  root: string,
  file: string,
  line: number,
  field: Field,
): Promise<string[]> {
  try {
    const directory = await realpath(root);
    const path = await realpath(resolve(directory, file));
    const inside = relative(directory, path);
    if (
      isAbsolute(inside) ||
      inside === '..' ||
      inside.startsWith('..' + sep) ||
      !inside.endsWith('.prisma')
    ) {
      return ['', '', ''];
    }
    const lines = (await readFile(path, 'utf8')).split(/\r?\n/);
    return redactPrismaContext(
      [lines[line - 2] ?? '', lines[line - 1] ?? '', lines[line] ?? ''],
      field,
    );
  } catch {
    return ['', '', ''];
  }
}
