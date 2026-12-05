import { posix } from 'node:path';
// Load the pinned WASM parser without Prisma's CLI and engine bootstrap modules.
import prisma from '@prisma/internals/dist/engine-commands/getDmmf.js';
import type { Evidence, ModelFact } from '../schema.js';
import { evidence } from './ast.js';

type SchemaFile = [file: string, text: string];
interface ModelLocation {
  file: string;
  line: number;
  fields: Map<string, number>;
}

function locations(files: SchemaFile[]) {
  const models = new Map<string, ModelLocation>();
  for (const [file, text] of files) {
    let current: ModelLocation | undefined;
    for (const [index, line] of text.split(/\r?\n/).entries()) {
      const header = /^\s*(?:model|view)\s+(\w+)\s*\{/.exec(line);
      if (header) {
        current = { file, line: index + 1, fields: new Map() };
        models.set(header[1], current);
      } else if (/^\s*}/.test(line)) {
        current = undefined;
      } else if (current) {
        const field = /^\s*(\w+)\s+\w+/.exec(line);
        if (field) current.fields.set(field[1], index + 1);
      }
    }
  }
  return models;
}

export async function extractPrisma(
  files: SchemaFile[],
): Promise<{ models: ModelFact[]; diagnostics: Evidence[] }> {
  const roots = files
    .filter(([file]) => posix.basename(file) === 'schema.prisma')
    .map(([file]) => posix.dirname(file))
    .sort((a, b) => b.length - a.length);
  const groups = new Map<string, SchemaFile[]>();
  for (const entry of files) {
    const [file] = entry;
    const root =
      roots.find((dir) => dir === '.' || file.startsWith(dir + '/')) ??
      posix.dirname(file);
    const group = groups.get(root) ?? [];
    group.push(entry);
    groups.set(root, group);
  }
  const models: ModelFact[] = [];
  const diagnostics: Evidence[] = [];
  for (const group of groups.values()) {
    const positions = locations(group);
    try {
      const { datamodel } = await prisma.getDMMF({ datamodel: group });
      for (const model of datamodel.models) {
        const location = positions.get(model.name);
        if (!location) continue;
        models.push({
          ...evidence(
            location.file,
            location.line,
            `Prisma model ${model.name}`,
          ),
          kind: 'store',
          name: model.name,
          fields: model.fields.map((field) => ({
            ...evidence(
              location.file,
              location.fields.get(field.name) ?? location.line,
              `${field.name} ${field.type}`,
            ),
            name: field.name,
            type: field.type,
            fieldKind: field.kind,
            required: field.isRequired,
            list: field.isList,
            relation:
              field.relationName === undefined
                ? undefined
                : {
                    model: field.type,
                    name: field.relationName,
                    fromFields: [...(field.relationFromFields ?? [])],
                    toFields: [...(field.relationToFields ?? [])],
                    onDelete: field.relationOnDelete,
                  },
          })),
        });
      }
    } catch {
      for (const [file] of group)
        diagnostics.push(
          evidence(file, 1, 'Prisma schema could not be parsed or validated'),
        );
    }
  }
  return { models, diagnostics };
}
