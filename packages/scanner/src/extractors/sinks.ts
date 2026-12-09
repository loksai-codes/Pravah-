import { Node, SyntaxKind } from 'ts-morph';
import { z } from 'zod';
import type { SinkFact } from '../schema.js';
import {
  access,
  at,
  enclosingFunction,
  FileAnalysis,
  key,
  literal,
  objectEntries,
  origins,
  unique,
  unwrap,
} from './ast.js';
import { scopes } from './controls.js';

export const sinkConfigSchema = z.object({
  sdk: z.array(
    z.object({
      name: z.string().min(1),
      modules: z.array(z.string().min(1)).min(1),
      methods: z.array(z.string().min(1)).min(1),
      // Argument properties that carry personal data by the SDK's contract,
      // such as an email recipient.
      personal: z.array(z.string().min(1)).optional(),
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

// Local helpers often build an SDK payload. Follow their direct return values.
function returnedValues(call: Node, analysis: FileAnalysis): Node[] {
  if (!Node.isCallExpression(call)) return [];
  const callee = unwrap(call.getExpression());
  if (!Node.isIdentifier(callee)) return [];
  const declaration = (
    callee.getSymbol()?.getAliasedSymbol() ?? callee.getSymbol()
  )?.getDeclarations()[0];
  const initializer = analysis.value(callee);
  const fn = Node.isFunctionDeclaration(declaration)
    ? declaration
    : initializer &&
        (Node.isArrowFunction(initializer) ||
          Node.isFunctionExpression(initializer))
      ? initializer
      : undefined;
  if (!fn) return [];
  const body = fn.getBody();
  if (!body) return [];
  if (!Node.isBlock(body)) return [body];
  return body
    .getDescendantsOfKind(SyntaxKind.ReturnStatement)
    .filter((statement) => enclosingFunction(statement) === fn)
    .flatMap((statement) => statement.getExpression() ?? []);
}

function references(
  root: Node,
  analysis: FileAnalysis,
  options?: { redacted: readonly string[] },
) {
  const found = new Set<string>();
  const seen = new Set<Node>();

  function visit(node: Node, suffix?: string, objectPath = '') {
    const value = unwrap(node);
    if (seen.has(value)) return;
    seen.add(value);

    const path = referencePath(value);
    if (path) found.add(suffix ? path + '.' + suffix : path);
    if (Node.isIdentifier(value)) {
      const added = analysis.value(value);
      if (added) visit(added, suffix, objectPath);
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
        if (Node.isSpreadAssignment(property))
          visit(property.getExpression(), undefined, objectPath);
        if (
          Node.isPropertyAssignment(property) ||
          Node.isShorthandPropertyAssignment(property)
        ) {
          const name = key(property.getNameNode());
          const propertyPath = name
            ? objectPath
              ? objectPath + '.' + name
              : name
            : objectPath;
          if (options?.redacted.includes(propertyPath)) continue;
          const initializer = Node.isPropertyAssignment(property)
            ? property.getInitializer()
            : property.getNameNode();
          if (
            initializer &&
            (!options ||
              (!Node.isLiteralExpression(unwrap(initializer)) &&
                ![
                  SyntaxKind.NullKeyword,
                  SyntaxKind.TrueKeyword,
                  SyntaxKind.FalseKeyword,
                ].includes(unwrap(initializer).getKind())))
          ) {
            if (name) found.add(name);
            visit(initializer, undefined, propertyPath);
          }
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
      for (const returned of returnedValues(value, analysis))
        visit(returned, suffix, objectPath);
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

function pinoRedaction(
  receiver: Node | undefined,
  analysis: FileAnalysis,
): string[] {
  if (!receiver) return [];
  const initializer = unwrap(analysis.value(receiver) ?? receiver);
  if (
    !Node.isCallExpression(initializer) ||
    access(initializer.getExpression())?.name === 'child' ||
    !origins(initializer.getExpression(), analysis).some(
      (origin) => origin.module === 'pino',
    )
  )
    return [];
  const option = objectEntries(initializer.getArguments()[0], analysis).get(
    'redact',
  );
  if (!option) return [];
  const paths = objectEntries(option, analysis).get('paths') ?? option;
  const array = unwrap(analysis.value(paths) ?? paths);
  if (!Node.isArrayLiteralExpression(array)) return [];
  return array
    .getElements()
    .map(literal)
    .filter(
      (path): path is string =>
        path !== undefined && /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(path),
    );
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
      const redactedPaths =
        service === 'pino' ? pinoRedaction(member?.receiver, analysis) : [];
      const args = call.getArguments();
      const all = unique(
        args.flatMap((argument) => [...references(argument, analysis)]),
      );
      const unredacted = unique(
        args.flatMap((argument) => [
          ...references(argument, analysis, { redacted: redactedPaths }),
        ]),
      );
      facts.push({
        ...at(call, `${category} ${name}.${method}`),
        kind: 'sink',
        category,
        service: name,
        method,
        scopes: scopes(call),
        redactedPaths: redactedPaths.length ? redactedPaths : undefined,
        unredactedReferences:
          unredacted.length < all.length ? unredacted : undefined,
        personalReferences: sdk?.personal
          ? unredacted.filter((reference) =>
              sdk.personal?.includes(reference.split('.').at(-1) ?? ''),
            )
          : undefined,
        references: all,
      });
      break;
    }
  }
  return facts;
}
