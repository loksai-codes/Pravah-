import {
  Node,
  SyntaxKind,
  type BindingElement,
  type FunctionLikeDeclaration,
  type ParameterDeclaration,
} from 'ts-morph';
import type { RouteFact } from '../schema.js';
import { guardianGate } from './controls.js';
import {
  access,
  at,
  enclosingFunction,
  FileAnalysis,
  key,
  literal,
  origins,
  unique,
  unwrap,
} from './ast.js';

const methods = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
] as const;
type Handler = Node & FunctionLikeDeclaration;
type Method = (typeof methods)[number];
const isMethod = (value: string): value is Method =>
  methods.some((method) => method === value);
type Input = { type: 'request' | 'body' | 'form' | 'validation'; path: string };

function functionOf(
  node: Node | undefined,
  analysis: FileAnalysis,
  seen = new Set<Node>(),
): Handler | undefined {
  if (!node || seen.has(node)) return;
  const value = unwrap(node);
  if (Node.isFunctionLikeDeclaration(value)) return value;
  if (Node.isVariableDeclaration(value))
    return functionOf(value.getInitializer(), analysis, seen.add(node));
  const symbol = value.getSymbol();
  const declaration = (
    symbol?.getAliasedSymbol() ?? symbol
  )?.getDeclarations()[0];
  return functionOf(
    analysis.value(value) ?? declaration,
    analysis,
    seen.add(node),
  );
}

function isServerDirective(statement: Node) {
  return (
    Node.isExpressionStatement(statement) &&
    literal(statement.getExpression()) === 'use server'
  );
}

function hasServerDirective(statements: Node[]) {
  for (const statement of statements) {
    if (
      !Node.isExpressionStatement(statement) ||
      literal(statement.getExpression()) === undefined
    )
      return false;
    if (isServerDirective(statement)) return true;
  }
  return false;
}

function child(input: Input, property: string): Input | undefined {
  if (input.type === 'request')
    return property === 'body' ? { type: 'body', path: '' } : undefined;
  if (input.type === 'validation')
    return property === 'data' ? { type: 'body', path: input.path } : undefined;
  if (input.type === 'form') return;
  return {
    type: 'body',
    path: input.path ? input.path + '.' + property : property,
  };
}

function bindingProperty(element: BindingElement) {
  return element.getDotDotDotToken()
    ? undefined
    : key(element.getPropertyNameNode() ?? element.getNameNode());
}

function fieldsRead(handler: Handler, analysis: FileAnalysis, action: boolean) {
  const fields = new Set<string>();
  const parameters = handler.getParameters();
  const inputs = new Map<ParameterDeclaration, Input>();
  for (const [index, parameter] of parameters.entries()) {
    if (!action && index > 0) break;
    const isForm =
      parameter.getType().getSymbol()?.getName() === 'FormData' ||
      parameter.getTypeNode()?.getText() === 'FormData';
    inputs.set(parameter, {
      type: action ? (isForm ? 'form' : 'body') : 'request',
      path: '',
    });
  }

  function trace(node: Node, seen = new Set<Node>()): Input | undefined {
    const value = unwrap(node);
    if (seen.has(value)) return;
    const next = new Set(seen).add(value);
    const declaration = value.getSymbol()?.getDeclarations()[0];
    if (Node.isParameterDeclaration(declaration))
      return inputs.get(declaration);
    if (Node.isBindingElement(declaration) && Node.isIdentifier(value))
      return resolveBinding(declaration, next);

    const member = access(value);
    if (member) {
      const input = trace(member.receiver, next);
      if (input) return child(input, member.name);
    }
    if (Node.isCallExpression(value)) {
      const callee = access(value.getExpression());
      if (!callee) return;
      const input = trace(callee.receiver, next);
      if (
        input?.type === 'request' &&
        ['json', 'formData'].includes(callee.name)
      ) {
        return { type: callee.name === 'formData' ? 'form' : 'body', path: '' };
      }
      const argument = value.getArguments()[0];
      const argumentInput = argument ? trace(argument, next) : undefined;
      if (
        callee.name === 'fromEntries' &&
        callee.receiver.getText() === 'Object' &&
        argumentInput?.type === 'form'
      ) {
        return { type: 'body', path: '' };
      }
      if (argumentInput?.type === 'body') {
        if (['parse', 'parseAsync'].includes(callee.name)) return argumentInput;
        if (['safeParse', 'safeParseAsync'].includes(callee.name))
          return { ...argumentInput, type: 'validation' };
      }
    }
    const initializer = analysis.value(value);
    if (initializer) return trace(initializer, next);
  }

  function resolveBinding(
    element: BindingElement,
    seen: Set<Node>,
  ): Input | undefined {
    const parent = element.getParent().getParent();
    const input = Node.isBindingElement(parent)
      ? resolveBinding(parent, seen)
      : Node.isParameterDeclaration(parent)
        ? inputs.get(parent)
        : Node.isVariableDeclaration(parent) && parent.getInitializer()
          ? trace(parent.getInitializerOrThrow(), seen)
          : undefined;
    const property = bindingProperty(element);
    return input && property ? child(input, property) : undefined;
  }

  handler.forEachDescendant((node, traversal) => {
    if (Node.isFunctionLikeDeclaration(node)) {
      traversal.skip();
      return;
    }
    if (
      Node.isPropertyAccessExpression(node) ||
      Node.isElementAccessExpression(node)
    ) {
      const field = trace(node);
      if (field?.path) fields.add(field.path);
    }
    if (Node.isBindingElement(node)) {
      const field = resolveBinding(node, new Set());
      if (field?.path) fields.add(field.path);
    }
    if (Node.isCallExpression(node)) {
      const member = access(node.getExpression());
      if (!member || !['get', 'getAll', 'has'].includes(member.name)) return;
      const field = literal(node.getArguments()[0]);
      const input = trace(member.receiver);
      if (
        field &&
        (input?.type === 'form' ||
          (action && input?.type === 'body' && !input.path))
      )
        fields.add(field);
    }
  });
  return unique(fields);
}

function nextPath(
  file: string,
  directory: 'app' | 'pages',
): string | undefined {
  const parts = file.split('/');
  const start = parts.indexOf(directory);
  if (start < 0) return;
  const segments = parts.slice(start + 1);
  const basename = segments.pop();
  if (directory === 'pages') {
    if (segments[0] !== 'api' && !/^api\./.test(basename ?? '')) return;
    const page = basename?.replace(/\.[cm]?tsx?$/, '');
    if (page && page !== 'index') segments.push(page);
  }
  return (
    '/' +
    segments
      .filter(
        (segment) => !/^\(.*\)$/.test(segment) && !segment.startsWith('@'),
      )
      .join('/')
  );
}

function pagesMethods(handler: Handler) {
  const request = handler.getParameters()[0]?.getNameNode().getSymbol();
  const isRequestMethod = (node: Node) => {
    const member = access(node);
    return (
      member?.name === 'method' &&
      request &&
      member.receiver.getSymbol()?.compilerSymbol === request.compilerSymbol
    );
  };
  const found = new Set<Method>();
  handler.forEachDescendant((node, traversal) => {
    if (Node.isFunctionLikeDeclaration(node)) traversal.skip();
    if (
      Node.isBinaryExpression(node) &&
      [
        SyntaxKind.EqualsEqualsEqualsToken,
        SyntaxKind.EqualsEqualsToken,
      ].includes(node.getOperatorToken().getKind())
    ) {
      const { left, right } = { left: node.getLeft(), right: node.getRight() };
      const method = isRequestMethod(left)
        ? literal(right)
        : isRequestMethod(right)
          ? literal(left)
          : undefined;
      if (method && isMethod(method)) found.add(method);
    }
    if (Node.isSwitchStatement(node) && isRequestMethod(node.getExpression())) {
      for (const clause of node.getCaseBlock().getClauses()) {
        const method = Node.isCaseClause(clause)
          ? literal(clause.getExpression())
          : undefined;
        if (method && isMethod(method)) found.add(method);
      }
    }
  });
  return found.size ? [...found] : ['ANY' as const];
}

export function actionPaths(analyses: FileAnalysis[]): Map<Node, Set<string>> {
  const routes = new Map<Node, Set<string>>();
  for (const analysis of analyses) {
    const file = analysis.file.getFilePath();
    if (!/\/page\.[cm]?tsx?$/.test(file)) continue;
    const path = nextPath(file, 'app');
    if (path === undefined) continue;
    for (const attribute of analysis.file.getDescendantsOfKind(
      SyntaxKind.JsxAttribute,
    )) {
      if (!['action', 'formAction'].includes(attribute.getNameNode().getText()))
        continue;
      const initializer = attribute.getInitializer();
      if (!Node.isJsxExpression(initializer)) continue;
      let expression = initializer.getExpression();
      if (Node.isCallExpression(expression)) {
        const binding = access(expression.getExpression());
        if (binding?.name === 'bind') expression = binding.receiver;
      }
      const handler = functionOf(expression, analysis);
      if (!handler) continue;
      const existing = routes.get(handler) ?? new Set<string>();
      existing.add(path);
      routes.set(handler, existing);
    }
  }
  return routes;
}

export function extractRoutes(
  analysis: FileAnalysis,
  actions: Map<Node, Set<string>>,
): RouteFact[] {
  const { file } = analysis;
  const path = file.getFilePath();
  const facts: RouteFact[] = [];
  const add = (
    node: Node,
    framework: RouteFact['framework'],
    method: RouteFact['method'],
    route: string | null,
    handlers: Handler[],
    handlerName: string | null = null,
  ) => {
    facts.push({
      ...at(node, `${framework} ${method} handler`),
      kind: 'source',
      framework,
      method,
      path: route,
      handler: handlerName,
      handlers: handlers.map((handler) => at(handler, 'Route handler')),
      guardianGate: handlers.flatMap(guardianGate),
      fields: unique(
        handlers.flatMap((handler) =>
          fieldsRead(handler, analysis, framework === 'next-action'),
        ),
      ),
    });
  };

  const appPath = nextPath(path, 'app');
  const pagesPath = nextPath(path, 'pages');
  const appRoute = appPath !== undefined && /\/route\.[cm]?ts$/.test(path);
  const serverModule = hasServerDirective(file.getStatements());
  const exports =
    appRoute || pagesPath !== undefined || serverModule
      ? file.getExportedDeclarations()
      : new Map<string, Node[]>();
  const actionHandlers = new Set<Node>();
  const addAction = (handler: Handler, name: string | null) => {
    const paths = actions.get(handler) ?? [
      /\/page\.[cm]?tsx?$/.test(path) ? (appPath ?? null) : null,
    ];
    for (const route of paths)
      add(handler, 'next-action', 'POST', route, [handler], name);
    actionHandlers.add(handler);
  };
  for (const [name, declarations] of exports) {
    for (const declaration of declarations) {
      const handler = functionOf(declaration, analysis);
      if (!handler) continue;
      if (appRoute && isMethod(name))
        add(declaration, 'next-app', name, appPath, [handler], name);
      if (pagesPath !== undefined && name === 'default') {
        for (const method of pagesMethods(handler))
          add(declaration, 'next-pages', method, pagesPath, [handler]);
      }
      if (serverModule && !actionHandlers.has(handler))
        addAction(handler, name);
    }
  }

  for (const directive of file
    .getDescendantsOfKind(SyntaxKind.ExpressionStatement)
    .filter(isServerDirective)) {
    const handler = enclosingFunction(directive);
    if (!handler || actionHandlers.has(handler)) continue;
    const parent = directive.getParent();
    if (!Node.isBlock(parent) || !hasServerDirective(parent.getStatements()))
      continue;
    addAction(
      handler,
      Node.isFunctionDeclaration(handler) ? (handler.getName() ?? null) : null,
    );
  }

  for (const call of analysis.calls) {
    const member = access(call.getExpression());
    if (!member) continue;
    const method = member.name.toUpperCase();
    if (
      !isMethod(method) ||
      !origins(member.receiver, analysis).some(
        (origin) => origin.module === 'express',
      )
    )
      continue;
    const [pathArgument, ...args] = call.getArguments();
    if (!pathArgument || args.length === 0) continue;
    const handlers = args
      .map((argument) => functionOf(argument, analysis))
      .filter((handler) => handler !== undefined);
    add(call, 'express', method, literal(pathArgument) ?? null, handlers);
  }
  return facts;
}
