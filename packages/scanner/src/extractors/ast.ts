import { Node, SyntaxKind, type Expression, type SourceFile } from 'ts-morph';
import type { Evidence } from '../schema.js';

export function evidence(
  file: string,
  line: number,
  snippet: string,
): Evidence {
  return { file, line, snippet: snippet.slice(0, 160) };
}

export function at(node: Node, snippet: string): Evidence {
  return evidence(
    node.getSourceFile().getFilePath().slice(1),
    node.getStartLineNumber(),
    snippet,
  );
}

export function literal(node: Node | undefined): string | undefined {
  if (
    Node.isStringLiteral(node) ||
    Node.isNoSubstitutionTemplateLiteral(node)
  ) {
    return node.getLiteralValue();
  }
}

export function key(node: Node): string | undefined {
  if (Node.isIdentifier(node) || Node.isNumericLiteral(node))
    return node.getText();
  if (Node.isComputedPropertyName(node)) return literal(node.getExpression());
  return literal(node);
}

export function access(node: Node | undefined) {
  if (Node.isPropertyAccessExpression(node)) {
    return { receiver: node.getExpression(), name: node.getName() };
  }
  if (Node.isElementAccessExpression(node)) {
    const name = literal(node.getArgumentExpression());
    if (name !== undefined) return { receiver: node.getExpression(), name };
  }
}

export function enclosingFunction(node: Node) {
  return node.getFirstAncestor(Node.isFunctionLikeDeclaration);
}

export function unwrap(node: Node): Node {
  if (
    Node.isParenthesizedExpression(node) ||
    Node.isAsExpression(node) ||
    Node.isNonNullExpression(node) ||
    Node.isAwaitExpression(node) ||
    Node.isSatisfiesExpression(node) ||
    Node.isTypeAssertion(node)
  ) {
    return unwrap(node.getExpression());
  }
  return node;
}

export class FileAnalysis {
  readonly calls;
  private readonly assignments = new Map<
    Node,
    { target: Node; value: Expression }[]
  >();

  constructor(readonly file: SourceFile) {
    this.calls = file.getDescendantsOfKind(SyntaxKind.CallExpression);
    for (const assignment of file.getDescendantsOfKind(
      SyntaxKind.BinaryExpression,
    )) {
      const left = assignment.getLeft();
      if (
        !Node.isIdentifier(left) ||
        assignment.getOperatorToken().getKind() !== SyntaxKind.EqualsToken
      )
        continue;
      const declaration = left.getSymbol()?.getDeclarations()[0];
      if (!declaration || declaration.getSourceFile() !== file) continue;
      const assignments = this.assignments.get(declaration) ?? [];
      assignments.push({ target: left, value: assignment.getRight() });
      this.assignments.set(declaration, assignments);
    }
  }

  value(node: Node): Node | undefined {
    if (!Node.isIdentifier(node)) return;
    const symbol = node.getSymbol();
    if (!symbol) return;
    // Shorthand property symbols represent the object member. Resolve the bound value.
    const shorthand = node.getParentIfKind(
      SyntaxKind.ShorthandPropertyAssignment,
    );
    const binding = shorthand?.getValueSymbol() ?? symbol;
    const declaration = (
      binding.getAliasedSymbol() ?? binding
    ).getDeclarations()[0];
    if (!Node.isVariableDeclaration(declaration)) return;
    if (
      declaration.getSourceFile() === this.file &&
      node.getSourceFile() === this.file
    ) {
      const assignment = this.assignments
        .get(declaration)
        ?.filter(
          ({ target }) =>
            target.getStart() < node.getStart() &&
            enclosingFunction(target) === enclosingFunction(node),
        )
        .at(-1);
      if (assignment) return assignment.value;
    }
    return declaration.getInitializer();
  }
}

interface Origin {
  module: string;
  name: string;
}

function imported(node: Node): Origin | undefined {
  if (!Node.isIdentifier(node)) return;
  const declaration = node.getSymbol()?.getDeclarations()[0];
  if (!declaration) return;
  const entry = declaration.getFirstAncestorByKind(
    SyntaxKind.ImportDeclaration,
  );
  if (!entry) return;
  const name = Node.isImportSpecifier(declaration)
    ? declaration.getName()
    : Node.isNamespaceImport(declaration)
      ? '*'
      : 'default';
  return { module: entry.getModuleSpecifierValue(), name };
}

export function origins(
  node: Node,
  analysis: FileAnalysis,
  seen = new Set<Node>(),
): Origin[] {
  const value = unwrap(node);
  if (seen.has(value)) return [];
  const next = new Set(seen).add(value);
  const fromImport = imported(value);
  const initializer = analysis.value(value);
  const member = access(value);
  if (initializer) {
    const resolved = origins(initializer, analysis, next);
    return fromImport ? [fromImport, ...resolved] : resolved;
  }
  if (fromImport) return [fromImport];
  if (member) {
    return origins(member.receiver, analysis, next).map((origin) => ({
      ...origin,
      name: origin.name === '*' ? member.name : origin.name,
    }));
  }
  if (Node.isCallExpression(value) || Node.isNewExpression(value)) {
    return origins(value.getExpression(), analysis, next);
  }
  if (Node.isConditionalExpression(value)) {
    return [
      ...origins(value.getWhenTrue(), analysis, next),
      ...origins(value.getWhenFalse(), analysis, next),
    ];
  }
  if (
    Node.isBinaryExpression(value) &&
    [SyntaxKind.QuestionQuestionToken, SyntaxKind.BarBarToken].includes(
      value.getOperatorToken().getKind(),
    )
  ) {
    return [
      ...origins(value.getLeft(), analysis, next),
      ...origins(value.getRight(), analysis, next),
    ];
  }
  if (
    Node.isIdentifier(value) &&
    !value
      .getSymbol()
      ?.getDeclarations()
      .some((item) => !item.getSourceFile().isDeclarationFile())
  ) {
    return [{ module: 'global', name: value.getText() }];
  }
  return [];
}

export function objectEntries(
  node: Node | undefined,
  analysis: FileAnalysis,
  seen = new Set<Node>(),
): Map<string, Node> {
  if (!node) return new Map();
  const value = unwrap(node);
  if (seen.has(value)) return new Map();
  const next = new Set(seen).add(value);
  const initializer = analysis.value(value);
  if (initializer) return objectEntries(initializer, analysis, next);
  const entries = new Map<string, Node>();
  if (!Node.isObjectLiteralExpression(value)) return entries;
  for (const property of value.getProperties()) {
    if (Node.isSpreadAssignment(property)) {
      for (const [name, entry] of objectEntries(
        property.getExpression(),
        analysis,
        next,
      ))
        entries.set(name, entry);
    }
    if (
      Node.isPropertyAssignment(property) ||
      Node.isShorthandPropertyAssignment(property)
    ) {
      const name = key(property.getNameNode());
      const expression = Node.isPropertyAssignment(property)
        ? property.getInitializer()
        : property.getNameNode();
      if (name !== undefined && expression) entries.set(name, expression);
    }
  }
  return entries;
}

export function unique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}
