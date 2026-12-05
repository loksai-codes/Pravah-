import {
  assessment,
  controlRoute,
  isPersonal,
  linkedModels,
  stores,
  type CheckContext,
} from '../context.js';

export function evaluate(context: CheckContext) {
  const models = linkedModels(context);
  const personal = stores(context).filter(({ field }) => isPersonal(field));
  const covered = new Set<string>();
  const deleted = new Set<string>();
  for (const write of context.inventory.writes) {
    if (
      !write.ownership ||
      !controlRoute(
        context.inventory,
        write.scopes,
        (route) =>
          route.method === 'DELETE' ||
          (['POST', 'PATCH'].includes(route.method) &&
            /(?:delete|eras(?:e|ure)|anonymi[sz])/.test(
              (route.path ?? route.handler ?? '').toLowerCase(),
            )),
      )
    )
      continue;
    if (write.operation === 'delete' || write.operation === 'deleteMany') {
      deleted.add(write.model);
    }
    if (write.operation === 'update') {
      const fields = personal.filter(
        ({ field }) => field.model === write.model,
      );
      if (
        fields.length &&
        fields.every(({ field }) => write.clearedFields?.includes(field.name))
      ) {
        covered.add(write.model);
      }
    }
  }
  let previous = -1;
  while (previous !== deleted.size) {
    previous = deleted.size;
    for (const model of models) {
      if (
        model.fields.some(
          (field) =>
            field.relation?.onDelete === 'Cascade' &&
            deleted.has(field.relation.model),
        )
      ) {
        deleted.add(model.name);
      }
    }
  }
  for (const model of deleted) covered.add(model);
  const missing = models.filter((model) => !covered.has(model.name));
  return assessment(
    models.length > 0,
    missing,
    'No authenticated, owner-scoped deletion or clearing of the observed personal fields was found for ' +
      missing.map((model) => model.name).join(', ') +
      '. Review linked records and copies.',
  );
}
