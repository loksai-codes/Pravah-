'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { Background, Controls, MarkerType, Position, ReactFlow } from '@xyflow/react';
import { ArrowRight, Braces, Database, Radio, TriangleAlert } from 'lucide-react';
import '@xyflow/react/dist/style.css';

const kinds = { source: 'Source', store: 'Store', sink: 'Sink' };
const compactQuery = '(max-width: 600px)';

function subscribeToCompact(change: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}

export function FlowMap({ nodes, edges }: {
  nodes: { id: string; label: string; kind: 'source' | 'store' | 'sink' }[];
  edges: { id: string; fromNode: string; toNode: string; field: string; risky: boolean }[];
}) {
  const compact = useSyncExternalStore(subscribeToCompact, () => window.matchMedia(compactQuery).matches, () => false);
  const diagram = useMemo(() => {
    const columns = { source: 0, store: 1, sink: 2 };
    const rows = { source: 0, store: 0, sink: 0 };
    const counts = { source: 0, store: 0, sink: 0 };
    for (const node of nodes) counts[node.kind]++;
    const middle = Math.max(...Object.values(counts));
    const labels = new Map(nodes.map(({ id, label }) => [id, label]));
    return {
      labels,
      nodes: nodes.map(({ id, kind, label }) => {
        const offset = rows[kind]++ + (middle - counts[kind]) / 2;
        return {
          id, className: 'flow-node flow-node-' + kind,
          position: compact ? { x: offset * 224, y: columns[kind] * 112 } : { x: columns[kind] * 300, y: offset * 110 },
          sourcePosition: compact ? Position.Bottom : Position.Right,
          targetPosition: compact ? Position.Top : Position.Left,
          ariaLabel: kinds[kind] + ': ' + label,
          data: { label: <><small>{kinds[kind]}</small><strong>{label}</strong></> },
        };
      }),
      edges: edges.map(({ id, fromNode, toNode, field, risky }) => ({
        id, source: fromNode, target: toNode,
        ariaLabel: (risky ? 'Risky edge: ' : 'Flow: ') + field,
        style: { stroke: risky ? 'var(--edge-risk)' : 'var(--edge)', strokeWidth: risky ? 3 : 2, strokeDasharray: risky ? '7 5' : undefined },
        markerEnd: { type: MarkerType.ArrowClosed, color: risky ? 'var(--edge-risk)' : 'var(--edge)' },
      })),
    };
  }, [nodes, edges, compact]);
  if (!nodes.length) return <p className="empty-findings">No flow nodes were observed.</p>;

  return <>
    <ul className="flow-legend" aria-label="Map legend">
      <li className="legend-source"><Braces size={16} aria-hidden="true" /> Source</li>
      <li className="legend-store"><Database size={16} aria-hidden="true" /> Store</li>
      <li className="legend-sink"><Radio size={16} aria-hidden="true" /> Sink</li>
      <li><TriangleAlert size={16} aria-hidden="true" /><span className="dash-key" aria-hidden="true" /> Risky edge</li>
    </ul>
    <div className="map-canvas" aria-label="Data-flow map" role="region">
      <ReactFlow key={compact ? 'vertical' : 'horizontal'} fitView nodesDraggable={false} nodes={diagram.nodes} edges={diagram.edges}
        fitViewOptions={{ padding: 0.22, maxZoom: 1.15 }} minZoom={0.1} maxZoom={2}>
        <Background gap={20} color="var(--map-dot)" /><Controls showInteractive={false} />
      </ReactFlow>
    </div>
    {!!edges.length && <details className="flow-details">
      <summary>View field paths <span>({edges.length})</span></summary>
      <ul>{edges.map(({ id, fromNode, toNode, field, risky }) => <li key={id}>
        <code>{field}</code><span>{diagram.labels.get(fromNode) ?? fromNode} <ArrowRight size={14} aria-label="to" role="img" /> {diagram.labels.get(toNode) ?? toNode}</span>
        {risky && <strong>Risky edge</strong>}
      </li>)}</ul>
    </details>}
  </>;
}
