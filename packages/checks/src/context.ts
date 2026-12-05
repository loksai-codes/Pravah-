import { classifyField, normalize } from '@pravah/classifier';
import {
  scopedTo,
  writtenFields,
  type FlowGraph,
  type SinkNode,
  type StoreNode,
} from '@pravah/graph';
import type {
  Evidence,
  Inventory,
  RouteFact,
  StoreFact,
} from '@pravah/scanner';
import type { Assessment } from './catalogue.js';

export interface CheckContext {
  inventory: Inventory;
  graph: FlowGraph;
}
const ownerModel =
  /^(?:users?|accounts?|customers?|members?|profiles?|patients?|persons?|people)$/i;
const ownerField =
  /^(?:user|account|customer|owner|member|profile|patient|person)Id$/i;
export const isPersonal = (field: { category: string; confidence: number }) =>
  field.category !== 'none' && field.confidence >= 0.7;
export const stores = ({ graph }: CheckContext): StoreNode[] =>
  graph.nodes.filter((node) => node.kind === 'store');
export const sinks = (
  { graph }: CheckContext,
  category: SinkNode['sink']['category'],
) =>
  graph.nodes.filter(
    (node): node is SinkNode =>
      node.kind === 'sink' && node.sink.category === category,
  );

export function assessment(
  applicable: boolean,
  evidence: Evidence[] = [],
  explanation = '',
): Assessment {
  return {
    applicable,
    ...(evidence.length ? { observation: { evidence, explanation } } : {}),
  };
}

export const fieldName = (path: string) => path.split('.').at(-1) ?? path;

export function isAgeField(path: string) {
  return (
    classifyField({ name: fieldName(path), type: 'unknown', model: '' })
      .category === 'age_or_child'
  );
}

export function linkedModels(context: CheckContext) {
  const personal = new Set(
    stores(context)
      .filter(({ field }) => isPersonal(field))
      .map(({ field }) => field.model),
  );
  const { models } = context.inventory;
  const linked = new Set(
    models
      .filter(
        (model) =>
          (ownerModel.test(model.name) && personal.has(model.name)) ||
          (model.fields.some((field) => ownerField.test(field.name)) &&
            personal.has(model.name)),
      )
      .map((model) => model.name),
  );
  let size = -1;
  while (size !== linked.size) {
    size = linked.size;
    for (const model of models) {
      if (
        model.fields.some(
          (field) =>
            field.relation &&
            field.relation.fromFields.length > 0 &&
            linked.has(field.relation.model),
        )
      ) {
        linked.add(model.name);
      }
    }
  }
  return models.filter((model) => linked.has(model.name));
}

export function personalWrites(context: CheckContext) {
  const storeNodes = stores(context);
  return context.inventory.writes.flatMap((write) => {
    if (!['create', 'update', 'upsert'].includes(write.operation)) return [];
    const fields = writtenFields(write, storeNodes).filter(
      ({ field }) =>
        isPersonal(field) && !write.clearedFields?.includes(field.name),
    );
    const routes = context.inventory.routes.filter(
      (route) => scopedTo(route, write.scopes) && route.fields.length > 0,
    );
    return fields.length && routes.length ? [{ write, fields, routes }] : [];
  });
}

export function controlRoute(
  inventory: Inventory,
  scopes: StoreFact['scopes'],
  matches: (route: RouteFact) => boolean,
) {
  return inventory.routes.some(
    (route) => scopedTo(route, scopes) && matches(route),
  );
}

export function hasPersonalProcessing(context: CheckContext) {
  return (
    stores(context).some(({ field }) => isPersonal(field)) ||
    context.graph.nodes.some(
      (node) => node.kind === 'sink' && node.observedFields.some(isPersonal),
    ) ||
    context.inventory.routes.some((route) =>
      route.fields.some((field) =>
        isPersonal(
          classifyField({ name: fieldName(field), type: 'unknown', model: '' }),
        ),
      ),
    )
  );
}

export function roleIdentifier(name: string) {
  return normalize(name).replace(
    /(?:id|at|on|flag|recorded|given|granted|accepted|version|timestamp)$/,
    '',
  );
}
