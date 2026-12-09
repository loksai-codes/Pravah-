import { expect, it } from 'vitest';
import { findingTrace, storedGraph, type FlowEdge } from './flow-traces';

const edge = (id: string, fromNode: string, toNode: string, field: string, line: number): FlowEdge =>
  ({ id, fromNode, toNode, field, file: 'app.ts', line, risky: line === 3 });

it('starts at the selected evidence and adds only one hop with the same field', () => {
  const edges = [
    edge('direct', 'store', 'sink', 'email', 3),
    edge('upstream', 'source', 'store', 'email', 1),
    edge('other-field', 'source', 'store', 'phone', 2),
    edge('other-sink', 'source', 'elsewhere', 'email', 4),
  ];
  expect(findingTrace(edges, [{ file: 'app.ts', line: 3 }]).edges.map(({ id }) => id))
    .toEqual(['direct', 'upstream']);
  expect(findingTrace(edges, [{ file: 'other.ts', line: 3 }]).edges).toEqual([]);
});

it('bounds old oversized graphs and withholds the full map when data was dropped', () => {
  const edges = Array.from({ length: 400 }, (_, index) => edge(String(index), 'store', 'sink', 'email', 3));
  const graph = storedGraph([
    { id: 'store', label: 'Order.email', kind: 'store' },
    { id: 'sink', label: 'Logger', kind: 'sink' },
    { id: 'unused', label: 'Unrelated', kind: 'source' },
  ], edges, false, 300);
  expect(graph.edges).toHaveLength(300);
  expect(graph.nodes.map(({ id }) => id)).toEqual(['store', 'sink']);
  expect(graph.allowFullMap).toBe(false);
  const trace = findingTrace(graph.edges, [{ file: 'app.ts', line: 3 }]);
  expect(trace.edges).toHaveLength(40);
  expect(trace.limited).toBe(true);
});
