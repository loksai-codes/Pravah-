'use client';

import { Background, Controls, MarkerType, Position, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

export function FlowMap({ nodes, edges }: {
  nodes: { id: string; label: string; kind: 'source' | 'store' | 'sink' }[];
  edges: { id: string; fromNode: string; toNode: string; field: string; risky: boolean }[];
}) {
  const columns = { source: 0, store: 1, sink: 2 };
  const rows = { source: 0, store: 0, sink: 0 };
  if (!nodes.length) return <p>No flow nodes were observed.</p>;
  return <>
    <p className="mb-3 text-sm text-slate-600">Sources → Stores → Sinks. Red edges overlap finding evidence.</p>
    <div className="h-[420px] w-full overflow-hidden rounded-xl border border-slate-200" aria-label="Data-flow map">
      <ReactFlow fitView nodesDraggable={false}
        nodes={nodes.map(({ id, kind, label }) => ({
          id, position: { x: columns[kind] * 260, y: rows[kind]++ * 70 },
          sourcePosition: Position.Right, targetPosition: Position.Left, data: { label },
        }))}
        edges={edges.map(({ id, fromNode, toNode, field, risky }) => ({
          id, source: fromNode, target: toNode, label: field,
          style: { stroke: risky ? '#b91c1c' : '#64748b', strokeWidth: risky ? 3 : 1 },
          markerEnd: { type: MarkerType.ArrowClosed, color: risky ? '#b91c1c' : '#64748b' },
        }))}>
        <Background /><Controls showInteractive={false} />
      </ReactFlow>
    </div>
  </>;
}
