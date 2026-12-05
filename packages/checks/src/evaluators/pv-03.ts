import {
  assessment,
  controlRoute,
  linkedModels,
  type CheckContext,
} from '../context.js';

export function evaluate(context: CheckContext) {
  const models = linkedModels(context);
  const reads = context.inventory.reads ?? [];
  const exported = new Set(
    reads
      .filter(
        (read) =>
          read.ownership &&
          read.response &&
          controlRoute(
            context.inventory,
            read.scopes,
            (route) =>
              ['GET', 'POST'].includes(route.method) &&
              /export|download|data-access|portability/.test(
                (route.path ?? route.handler ?? '').toLowerCase(),
              ),
          ),
      )
      .flatMap((read) => [read.model, ...(read.includes ?? [])]),
  );
  const missing = models.filter((model) => !exported.has(model.name));
  return assessment(
    models.length > 0,
    missing,
    'An authenticated export returning an owner-scoped result was not found for ' +
      missing.map((model) => model.name).join(', ') +
      '. Review the data available through the export.',
  );
}
