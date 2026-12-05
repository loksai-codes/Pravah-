import { Node, SyntaxKind, type CallExpression } from 'ts-morph';
import type { ModelFact, ReadFact, StoreFact } from '../schema.js';
import { jsonResponse, ownership, scopes } from './controls.js';
import {
  access,
  at,
  enclosingFunction,
  FileAnalysis,
  objectEntries,
  origins,
  unique,
  unwrap,
} from './ast.js';

const operations = [
  'create',
  'update',
  'upsert',
  'delete',
  'deleteMany',
] as const;
type Operation = StoreFact['operation'];
function isOperation(name: string): name is Operation {
  return operations.some((operation) => operation === name);
}

function prismaClient(node: Node, analysis: FileAnalysis): boolean {
  if (
    origins(node, analysis).some(
      (origin) =>
        origin.module === '@prisma/client' ||
        (origin.name === 'PrismaClient' &&
          /(?:\/generated\/|\/prisma(?:\/client)?$)/.test(origin.module)),
    )
  ) {
    return true;
  }
  if (
    ['PrismaClient', 'TransactionClient'].includes(
      node.getType().getSymbol()?.getName() ?? '',
    )
  )
    return true;
  const declaration = node.getSymbol()?.getDeclarations()[0];
  if (!Node.isParameterDeclaration(declaration)) return false;
  const callback = enclosingFunction(declaration);
  const parent = callback?.getParent();
  if (!Node.isCallExpression(parent) || parent.getArguments()[0] !== callback)
    return false;
  const call = access(parent.getExpression());
  return call?.name === '$transaction' && prismaClient(call.receiver, analysis);
}

function objectFields(
  node: Node | undefined,
  analysis: FileAnalysis,
  depth = 0,
): string[] {
  if (!node || depth === 12) return [];
  const result: string[] = [];
  for (const [name, value] of objectEntries(node, analysis)) {
    result.push(
      name,
      ...objectFields(value, analysis, depth + 1).map(
        (field) => name + '.' + field,
      ),
    );
  }
  return result;
}

export function extractStores(
  analysis: FileAnalysis,
  models: ModelFact[],
): { writes: StoreFact[]; reads: ReadFact[] } {
  const delegates = new Map(
    models.map((model) => [
      model.name[0].toLowerCase() + model.name.slice(1),
      model,
    ]),
  );
  const modelByName = new Map(models.map((model) => [model.name, model]));
  const facts: StoreFact[] = [];
  const reads: ReadFact[] = [];

  function includedModels(
    model: string,
    options: Map<string, Node>,
    depth = 0,
  ): string[] {
    if (depth >= 8) return [];
    const relations = new Map([
      ...objectEntries(options.get('select'), analysis),
      ...objectEntries(options.get('include'), analysis),
    ]);
    return (modelByName.get(model)?.fields ?? []).flatMap((field) => {
      const option = relations.get(field.name);
      if (!field.relation || !option) return [];
      const children = objectEntries(option, analysis);
      if (
        children.size === 0 &&
        unwrap(option).getKind() !== SyntaxKind.TrueKeyword
      )
        return [];
      const related = field.relation.model;
      return [related, ...includedModels(related, children, depth + 1)];
    });
  }

  function record(
    call: CallExpression,
    model: string,
    operation: Operation,
    data: (Node | undefined)[],
    filter: Node | undefined,
    depth = 0,
  ) {
    const fact = {
      ...at(call, `Prisma ${model}.${operation}`),
      kind: 'store' as const,
      model,
      operation,
      fields: unique(data.flatMap((value) => objectFields(value, analysis))),
      filterFields: unique(objectFields(filter, analysis)),
      scopes: scopes(call),
      ownership: ownership(model, filter, call, analysis),
      clearedFields: unique(
        data.flatMap((value) =>
          [...objectEntries(value, analysis)]
            .filter(
              ([, field]) => unwrap(field).getKind() === SyntaxKind.NullKeyword,
            )
            .map(([name]) => name),
        ),
      ),
    };
    facts.push(fact);
    if (depth === 12) return;
    for (const value of data) {
      const fields = objectEntries(value, analysis);
      for (const field of modelByName.get(model)?.fields ?? []) {
        if (!field.relation) continue;
        for (const [method, argument] of objectEntries(
          fields.get(field.name),
          analysis,
        )) {
          if (!isOperation(method)) continue;
          const bare = unwrap(argument);
          const nested = Node.isArrayLiteralExpression(bare)
            ? bare.getElements()
            : [bare];
          for (const item of nested) {
            const options = objectEntries(item, analysis);
            const payloads =
              method === 'upsert'
                ? [options.get('create'), options.get('update')]
                : method === 'create' || method === 'update'
                  ? [options.get('data') ?? item]
                  : [];
            record(
              call,
              field.relation.model,
              method,
              payloads,
              options.get('where') ??
                (method === 'delete' || method === 'deleteMany'
                  ? item
                  : undefined),
              depth + 1,
            );
          }
        }
      }
    }
  }

  for (const call of analysis.calls) {
    const method = access(call.getExpression());
    if (!method) continue;
    const read = [
      'findUnique',
      'findUniqueOrThrow',
      'findFirst',
      'findFirstOrThrow',
      'findMany',
    ].includes(method.name);
    if (!read && !isOperation(method.name)) continue;
    const delegate =
      access(unwrap(method.receiver)) ??
      access(analysis.value(method.receiver));
    if (!delegate || !prismaClient(delegate.receiver, analysis)) continue;
    const model =
      delegates.get(delegate.name)?.name ??
      delegate.name[0].toUpperCase() + delegate.name.slice(1);
    const options = objectEntries(call.getArguments()[0], analysis);
    if (!isOperation(method.name)) {
      reads.push({
        ...at(call, `Prisma ${model}.${method.name}`),
        model,
        scopes: scopes(call),
        ownership: ownership(model, options.get('where'), call, analysis),
        response: jsonResponse(call, analysis),
        includes: unique(includedModels(model, options)),
      });
      continue;
    }
    const data =
      method.name === 'upsert'
        ? [options.get('create'), options.get('update')]
        : [options.get('data')];
    record(call, model, method.name, data, options.get('where'));
  }
  return { writes: facts, reads };
}
