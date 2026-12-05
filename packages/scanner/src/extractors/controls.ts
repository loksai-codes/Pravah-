import { Node, SyntaxKind, type CallExpression } from 'ts-morph';
import type { Evidence } from '../schema.js';
import { access, at, FileAnalysis, objectEntries, unwrap } from './ast.js';

export function scopes(node: Node): Evidence[] {
  return node
    .getAncestors()
    .filter(Node.isFunctionLikeDeclaration)
    .map((scope) => at(scope, 'Enclosing function'));
}

function callable(node: Node) {
  return access(node)?.name ?? (Node.isIdentifier(node) ? node.getText() : '');
}

function exits(statement: Node): boolean {
  if (Node.isReturnStatement(statement) || Node.isThrowStatement(statement))
    return true;
  if (Node.isBlock(statement)) return statement.getStatements().some(exits);
  if (!Node.isExpressionStatement(statement)) return false;
  const expression = statement.getExpression();
  return (
    Node.isCallExpression(expression) &&
    callable(expression.getExpression()) === 'redirect'
  );
}

function negativeBindings(node: Node, operator: SyntaxKind): Node[] {
  const value = unwrap(node);
  if (
    Node.isPrefixUnaryExpression(value) &&
    value.getOperatorToken() === SyntaxKind.ExclamationToken
  ) {
    return [unwrap(value.getOperand())];
  }
  if (
    Node.isBinaryExpression(value) &&
    value.getOperatorToken().getKind() === operator
  ) {
    return [
      ...negativeBindings(value.getLeft(), operator),
      ...negativeBindings(value.getRight(), operator),
    ];
  }
  return [];
}

function rootIdentifier(node: Node): Node {
  const member = access(node);
  return member ? rootIdentifier(unwrap(member.receiver)) : node;
}

function sameBinding(a: Node, b: Node) {
  const lhs = a.getSymbol()?.compilerSymbol;
  return lhs !== undefined && lhs === b.getSymbol()?.compilerSymbol;
}

function principalGuard(
  node: Node,
  call: CallExpression,
  analysis: FileAnalysis,
  seen = new Set<Node>(),
): Node | undefined {
  const value = unwrap(node);
  if (seen.has(value)) return;
  const next = new Set(seen).add(value);
  const property = access(value);
  if (
    property &&
    !/^(?:id|userId|accountId|customerId|memberId)$/.test(property.name)
  )
    return;
  const identifier = rootIdentifier(value);
  const declaration = identifier.getSymbol()?.getDeclarations()[0];
  if (!Node.isVariableDeclaration(declaration)) return;
  const initializer = declaration.getInitializer();
  if (!initializer) return;
  const expression = unwrap(initializer);
  if (!Node.isCallExpression(expression)) {
    if (!Node.isIdentifier(expression) && !access(expression)) return;
    return principalGuard(expression, call, analysis, next);
  }
  const method = callable(expression.getExpression());
  if (
    !/^(?:getUser|getCurrentUser|getSession|getServerSession|auth|requireAuth|requireUser|requireUserId|requireSession|requireCurrentUser)$/.test(
      method,
    )
  )
    return;
  if (!property && method !== 'requireUserId') return;
  const fn = declaration.getFirstAncestor(Node.isFunctionLikeDeclaration);
  if (!fn || !call.getAncestors().includes(fn)) return;
  const body = fn.getFirstChildByKind(SyntaxKind.Block);
  if (!Node.isBlock(body)) return;
  if (method.startsWith('require')) return expression;
  return body
    .getStatements()
    .find(
      (statement) =>
        Node.isIfStatement(statement) &&
        statement.getStart() < call.getStart() &&
        exits(statement.getThenStatement()) &&
        negativeBindings(
          statement.getExpression(),
          SyntaxKind.BarBarToken,
        ).some((binding) => sameBinding(rootIdentifier(binding), identifier)),
    );
}

const ownerKeys =
  /^(?:user|account|customer|owner|member|profile|patient|person)Id$/i;
const ownerRelations =
  /^(?:user|account|customer|owner|member|profile|patient|person)$/i;

export function ownership(
  model: string,
  filter: Node | undefined,
  call: CallExpression,
  analysis: FileAnalysis,
) {
  const entries = objectEntries(filter, analysis);
  const values: Node[] = [];
  for (const [key, value] of entries) {
    if (ownerKeys.test(key) || (key === 'id' && ownerRelations.test(model)))
      values.push(value);
    if (ownerRelations.test(key)) {
      const nested = objectEntries(value, analysis).get('id');
      if (nested) values.push(nested);
    }
  }
  for (const value of values) {
    const guard = principalGuard(value, call, analysis);
    if (guard)
      return at(
        guard,
        'Authentication guard and ownership-bound Prisma filter',
      );
  }
}

export function guardianGate(handler: Node): Evidence[] {
  if (!Node.isFunctionLikeDeclaration(handler)) return [];
  const body = handler.getFirstChildByKind(SyntaxKind.Block);
  if (!Node.isBlock(body)) return [];
  return body
    .getStatements()
    .filter(Node.isIfStatement)
    .filter((statement) => {
      const condition = unwrap(statement.getExpression());
      const ageLinked =
        !Node.isBinaryExpression(condition) ||
        condition
          .getDescendantsOfKind(SyntaxKind.Identifier)
          .some((name) =>
            /^(?:age|birthDate|dateOfBirth|dob|isMinor|isChild|underage)$/i.test(
              name.getText(),
            ),
          );
      return (
        ageLinked &&
        exits(statement.getThenStatement()) &&
        negativeBindings(condition, SyntaxKind.AmpersandAmpersandToken).some(
          (value) =>
            /^(?:parent|parental|guardian)Consent(?:Granted|Given|Verified)?$/i.test(
              callable(value),
            ),
        )
      );
    })
    .map((statement) =>
      at(
        statement,
        'Guard rejects a missing parental or guardian consent signal',
      ),
    );
}

function containsResult(
  node: Node,
  target: CallExpression,
  analysis: FileAnalysis,
  seen = new Set<Node>(),
): boolean {
  const value = unwrap(node);
  if (value === target) return true;
  if (seen.has(value)) return false;
  const next = new Set(seen).add(value);
  const initializer = analysis.value(value);
  if (initializer) return containsResult(initializer, target, analysis, next);
  if (Node.isArrayLiteralExpression(value)) {
    return value
      .getElements()
      .some((item) => containsResult(item, target, analysis, next));
  }
  return [...objectEntries(value, analysis).values()].some((item) =>
    containsResult(item, target, analysis, next),
  );
}

export function jsonResponse(
  target: CallExpression,
  analysis: FileAnalysis,
): Evidence | undefined {
  const fn = target.getFirstAncestor(Node.isFunctionLikeDeclaration);
  if (!fn) return;
  const receiver = fn.getParameters()[1]?.getNameNode();
  const response = analysis.calls.find((call) => {
    if (call.getFirstAncestor(Node.isFunctionLikeDeclaration) !== fn)
      return false;
    const member = access(call.getExpression());
    const argument = call.getArguments()[0];
    if (member?.name !== 'json' || !argument) return false;
    const object = member.receiver;
    const targetResponse =
      ['Response', 'NextResponse'].includes(object.getText()) ||
      (receiver && sameBinding(access(object)?.receiver ?? object, receiver)) ||
      (receiver &&
        Node.isCallExpression(object) &&
        sameBinding(
          access(object.getExpression())?.receiver ?? object,
          receiver,
        ));
    return targetResponse && containsResult(argument, target, analysis);
  });
  if (response) return at(response, 'JSON response returns the Prisma result');
}
