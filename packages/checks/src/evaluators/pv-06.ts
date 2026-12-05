import {
  assessment,
  isAgeField,
  personalWrites,
  stores,
  type CheckContext,
} from '../context.js';

export function evaluate(context: CheckContext) {
  const ageFields = stores(context).filter(
    ({ field }) => field.category === 'age_or_child' && field.confidence >= 0.7,
  );
  const ageRoutes = context.inventory.routes.filter((route) =>
    route.fields.some(isAgeField),
  );
  const writes = personalWrites(context).filter(({ fields }) =>
    fields.some(({ field }) => field.category === 'age_or_child'),
  );
  const ungatedWrites = writes.filter(
    ({ write, routes }) =>
      !routes.some((route) =>
        route.guardianGate?.some(
          (gate) => gate.file === write.file && gate.line < write.line,
        ),
      ),
  );
  const ungatedRoutes = ageRoutes.filter(
    (route) => !route.guardianGate?.length,
  );
  const unlinked = ageFields.filter(
    (node) =>
      !writes.some(({ fields }) =>
        fields.some((field) => field.id === node.id),
      ) && !ageRoutes.length,
  );
  return assessment(
    ageFields.length + ageRoutes.length > 0,
    [
      ...ungatedWrites.map(({ write }) => write),
      ...ungatedRoutes,
      ...unlinked.map((field) => field.evidence),
    ],
    'An age or date-of-birth field has no observed guardian-consent gate in its collection path. Review the age decision and how guardian consent is verified.',
  );
}
