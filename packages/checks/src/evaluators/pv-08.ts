import {
  assessment,
  hasPersonalProcessing,
  stores,
  type CheckContext,
} from '../context.js';

export function evaluate(context: CheckContext) {
  const applicable = hasPersonalProcessing(context);
  const { inventory } = context;
  const anchor =
    stores(context).find((node) => node.field.category !== 'none')?.evidence ??
    inventory.routes[0] ??
    inventory.sinks[0];
  return assessment(
    applicable,
    applicable && !inventory.signals.incidentRunbook.present && anchor
      ? [anchor]
      : [],
    'The repository handles personal fields and no breach or incident runbook was observed. Use an incident procedure template and have the procedure reviewed by the relevant humans.',
  );
}
