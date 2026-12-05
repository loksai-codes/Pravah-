import { Node } from 'ts-morph';
import { z } from 'zod';
import type { SinkFact } from '../schema.js';
import {
  access,
  at,
  FileAnalysis,
  key,
  objectEntries,
  origins,
  unique,
  unwrap,
} from './ast.js';

export const sinkConfigSchema = z.object({
  sdk: z.array(
    z.object({
      name: z.string().min(1),
      modules: z.array(z.string().min(1)).min(1),
      methods: z.array(z.string().min(1)).min(1),
    }),
  ),
});
export type SinkConfig = z.infer<typeof sinkConfigSchema>;

const logMethods = new Set([
  'log',
  'trace',
  'debug',
  'info',
  'warn',
  'error',
  'fatal',
  'silly',
  'verbose',
  'http',
  'emerg',
  'alert',
  'crit',
  'warning',
  'notice',
]);
const httpMethods = new Set([
  'request',
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'head',
  'options',
  'postForm',
  'putForm',
  'patchForm',
]);
const valueTransforms = new Set([
  'toString',
  'trim',
  'toLowerCase',
  'toUpperCase',
  'slice',
  'substring',
]);

function referencePath(node: Node): string | undefined {
  if (Node.isIdentifier(node)) return node.getText();
  const member = access(node);
  if (member) {
    const parent = referencePath(unwrap(member.receiver));
    return parent ? parent + '.' + member.name : member.name;
  }
}

function references(root: Node, analysis: FileAnalysis) {
  const found = new Set<string>();
  const seen = new Set<Node>();

  function visit(node: Node, suffix?: string) {
    const value = unwrap(node);
    if (seen.has(value)) return;
    seen.add(value);

    const path = referencePath(value);
    if (path) found.add(suffix ? path + '.' + suffix : path);
    if (Node.isIdentifier(value)) {
      const added = analysis.value(value);
      if (added) visit(added, suffix);
      const declaration = value.getSymbol()?.getDeclarations()[0];
      if (Node.isBindingElement(declaration)) {
        const property = key(
          declaration.getPropertyNameNode() ?? declaration.getNameNode(),
        );
        if (property) found.add(property);
        const parent = declaration.getParent().getParent();
        if (Node.isVariableDeclaration(parent) && property) {
          const initializer = parent.getInitializer();
          if (initializer) visit(initializer, property);
        }
      }
      return;
    }
    const member = access(value);
    if (member) {
      const base = analysis.value(member.receiver);
      if (base) {
        const property = objectEntries(base, analysis).get(member.name);
        if (property) visit(property, suffix);
        else visit(base, member.name);
      }
      return;
    }
    if (Node.isObjectLiteralExpression(value)) {
      for (const property of value.getProperties()) {
        if (Node.isSpreadAssignment(property)) visit(property.getExpression());
        if (
          Node.isPropertyAssignment(property) ||
          Node.isShorthandPropertyAssignment(property)
        ) {
          const name = key(property.getNameNode());
          if (name) found.add(name);
          const initializer = Node.isPropertyAssignment(property)
            ? property.getInitializer()
            : property.getNameNode();
          if (initializer) visit(initializer);
        }
      }
      return;
    }
    if (Node.isCallExpression(value)) {
      const call = access(value.getExpression());
      if (call?.name === 'stringify' && call.receiver.getText() === 'JSON') {
        const payload = value.getArguments()[0];
        if (payload) visit(payload);
      }
      if (call && valueTransforms.has(call.name)) visit(call.receiver);
      return;
    }
    if (Node.isNewExpression(value)) {
      return;
    }
    if (
      Node.isStringLiteral(value) ||
      Node.isNoSubstitutionTemplateLiteral(value)
    )
      return;
    value.forEachChild((child) => {
      visit(child);
    });
  }

  visit(root);
  return found;
}

export function extractSinks(
  analysis: FileAnalysis,
  config: SinkConfig,
): SinkFact[] {
  const facts: SinkFact[] = [];
  for (const call of analysis.calls) {
    const callee = unwrap(call.getExpression());
    const member = access(callee);
    const candidates = origins(member?.receiver ?? callee, analysis);
    for (const origin of candidates) {
      const method =
        member?.name ?? (origin.name === 'default' ? 'request' : origin.name);
      const memberPath = referencePath(callee) ?? method;
      const sdk = config.sdk.find(
        (rule) =>
          rule.modules.some((module) =>
            module.startsWith('*')
              ? origin.module.endsWith(module.slice(1))
              : origin.module === module,
          ) &&
          rule.methods.some(
            (name) => name === method || memberPath.endsWith('.' + name),
          ),
      );
      const globalMember =
        origin.module === 'global' &&
        ['globalThis', 'window'].includes(origin.name);
      const service =
        origin.module === 'global'
          ? globalMember
            ? method
            : origin.name
          : origin.module;
      const logger =
        service === 'console' ||
        (['winston', 'pino'].includes(service) && logMethods.has(method));
      const http =
        (service === 'fetch' && origin.module === 'global') ||
        (service === 'axios' && httpMethods.has(method));
      if (!logger && !http && !sdk) continue;
      const category = logger ? 'logger' : http ? 'http' : 'sdk';
      const name = sdk?.name ?? service;
      facts.push({
        ...at(call, `${category} ${name}.${method}`),
        kind: 'sink',
        category,
        service: name,
        method,
        references: unique(
          call
            .getArguments()
            .flatMap((argument) => [...references(argument, analysis)]),
        ),
      });
      break;
    }
  }
  return facts;
}
