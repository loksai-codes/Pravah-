import { z } from 'zod';

const maxMapEdges = 40;
const graph = z.array(z.object({ id: z.string(), label: z.string(), kind: z.enum(['source', 'store', 'sink']) }));
export type FlowNode = z.infer<typeof graph>[number];
export type Location = { file: string; line: number };
export type FlowEdge = {
  id: string; fromNode: string; toNode: string; field: string; risky: boolean;
  file: string | null; line: number | null;
};

export function storedGraph(raw: unknown, edges: FlowEdge[], truncated: boolean, maxStoredEdges: number) {
  const parsed = graph.safeParse(raw);
  const nodes = parsed.success ? parsed.data : [];
  const bounded = edges.slice(0, maxStoredEdges);
  const limited = truncated || edges.length > maxStoredEdges || nodes.length > maxStoredEdges * 2;
  const endpoints = new Set(bounded.flatMap(({ fromNode, toNode }) => [fromNode, toNode]));
  return {
    nodes: limited ? nodes.filter(({ id }) => endpoints.has(id)) : nodes,
    edges: bounded,
    limited,
    allowFullMap: !limited && edges.length <= maxMapEdges && nodes.length <= maxMapEdges * 2,
  };
}

export function findingTrace(edges: FlowEdge[], evidence: Location[]) {
  const matches = new Set(evidence.map(({ file, line }) => JSON.stringify([file, line])));
  const direct = edges.filter(({ file, line }) => matches.has(JSON.stringify([file, line])));
  const connections = new Set(direct.flatMap(({ fromNode, toNode, field }) =>
    [JSON.stringify([field, fromNode]), JSON.stringify([field, toNode])]));
  const directIds = new Set(direct.map(({ id }) => id));
  const adjacent = edges.filter(({ id, fromNode, toNode, field }) => !directIds.has(id) &&
    (connections.has(JSON.stringify([field, fromNode])) || connections.has(JSON.stringify([field, toNode]))));
  const related = [...direct, ...adjacent];
  return { edges: related.slice(0, maxMapEdges), limited: related.length > maxMapEdges };
}
