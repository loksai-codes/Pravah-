import {
  classifyField,
  normalize,
  type ClassifiedField,
  type Label,
} from '@pravah/classifier';
import type {
  Evidence,
  Inventory,
  RouteFact,
  SinkFact,
  StoreFact,
} from '@pravah/scanner';

export interface SourceNode {
  id: string;
  kind: 'source';
  label: string;
  evidence: Evidence;
  route: RouteFact;
}
export interface StoreNode {
  id: string;
  kind: 'store';
  label: string;
  evidence: Evidence;
  field: ClassifiedField;
}
export interface SinkNode {
  id: string;
  kind: 'sink';
  label: string;
  evidence: Evidence;
  sink: SinkFact;
  observedFields: (Label & { reference: string })[];
}
export type FlowNode = SourceNode | StoreNode | SinkNode;
export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  field: string;
  evidence: Evidence[];
}
export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

const last = (path: string) => path.split('.').at(-1) ?? path;
const referenceTerminal = (path: string) => normalize(last(path));
const at = ({ file, line, snippet }: Evidence): Evidence => ({
  file,
  line,
  snippet,
});
const nodeId = (
  kind: FlowNode['kind'],
  location: Evidence,
  ...labels: (string | null)[]
) => JSON.stringify([kind, location.file, location.line, ...labels]);

export function scopedTo(route: RouteFact, scopes: readonly Evidence[] = []) {
  return (route.handlers ?? [route]).some((handler) =>
    scopes.some(
      (scope) => handler.file === scope.file && handler.line === scope.line,
    ),
  );
}

export function writtenFields(write: StoreFact, stores: readonly StoreNode[]) {
  const topLevel = new Set(
    write.fields.filter((field) => !field.includes('.')).map(normalize),
  );
  return stores.filter(
    ({ field }) =>
      field.model === write.model && topLevel.has(normalize(field.name)),
  );
}

export function buildFlowGraph(
  inventory: Inventory,
  fields: readonly ClassifiedField[],
): FlowGraph {
  const sources: SourceNode[] = inventory.routes.map((route) => ({
    id: nodeId(
      'source',
      route,
      route.framework,
      route.method,
      route.path,
      route.handler,
    ),
    kind: 'source',
    label:
      route.method + ' ' + (route.path ?? route.handler ?? '(dynamic route)'),
    evidence: at(route),
    route,
  }));
  const stores: StoreNode[] = fields.map((field) => ({
    id: nodeId('store', field.evidence, field.model, field.name),
    kind: 'store',
    label: field.model + '.' + field.name,
    evidence: field.evidence,
    field,
  }));
  const sinks: SinkNode[] = inventory.sinks.map((sink, index) => ({
    id: nodeId('sink', sink, sink.service, sink.method, String(index)),
    kind: 'sink',
    label: sink.service + '.' + sink.method,
    evidence: at(sink),
    sink,
    observedFields: [],
  }));
  const edges = new Map<string, FlowEdge>();

  function connect(
    source: FlowNode,
    target: FlowNode,
    field: string,
    evidence: Evidence[],
  ) {
    const id = JSON.stringify([source.id, target.id, field]);
    if (edges.has(id)) return;
    edges.set(id, {
      id,
      source: source.id,
      target: target.id,
      field,
      evidence: evidence.map(at),
    });
  }

  for (const write of inventory.writes) {
    for (const source of sources.filter(({ route }) =>
      scopedTo(route, write.scopes),
    )) {
      const inputs = new Set(source.route.fields.map(referenceTerminal));
      for (const store of writtenFields(write, stores)) {
        if (inputs.has(normalize(store.field.name)))
          connect(source, store, store.field.name, [
            source.evidence,
            write,
            store.evidence,
          ]);
      }
    }
  }

  for (const sink of sinks) {
    const references = sink.sink.unredactedReferences ?? sink.sink.references;
    for (const reference of references) {
      const terminal = referenceTerminal(reference);
      const qualifier = normalize(reference.split('.').at(-2) ?? '');
      const modelFields = stores.filter(
        ({ field }) => normalize(field.model) === terminal,
      );
      const matching = stores.filter(
        ({ field }) => normalize(field.name) === terminal,
      );
      const qualified = matching.filter(
        ({ field }) => normalize(field.model) === qualifier,
      );
      const candidates = qualified.length
        ? qualified
        : [...modelFields, ...matching];
      for (const store of candidates) {
        connect(store, sink, reference, [store.evidence, sink.evidence]);
        sink.observedFields.push({
          reference,
          category: store.field.category,
          confidence: store.field.confidence,
          reason: store.field.reason,
        });
      }
      for (const source of sources) {
        if (
          scopedTo(source.route, sink.sink.scopes) &&
          source.route.fields.some(
            (field) => referenceTerminal(field) === terminal,
          )
        ) {
          connect(source, sink, reference, [source.evidence, sink.evidence]);
        }
      }
      if (candidates.length === 0 && sink.sink.personalReferences?.includes(reference)) {
        sink.observedFields.push({
          reference,
          category: 'contact',
          confidence: 0.9,
          reason: sink.sink.service + ' receives this value as a recipient address.',
        });
      } else if (candidates.length === 0) {
        sink.observedFields.push({
          reference,
          ...classifyField({
            name: last(reference),
            type: 'unknown',
            model: qualifier,
          }),
        });
      }
    }
  }
  return {
    nodes: [...sources, ...stores, ...sinks],
    edges: [...edges.values()],
  };
}

export function toReactFlow(graph: FlowGraph) {
  const columns = { source: 0, store: 1, sink: 2 };
  const rows = { source: 0, store: 0, sink: 0 };
  return {
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      position: { x: columns[node.kind] * 320, y: rows[node.kind]++ * 72 },
      data: { label: node.label, kind: node.kind, evidence: node.evidence },
    })),
    edges: graph.edges.map(({ id, source, target, field, evidence }) => ({
      id,
      source,
      target,
      label: field,
      data: { evidence },
    })),
  };
}
