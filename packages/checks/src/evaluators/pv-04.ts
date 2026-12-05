import { scopedTo } from '@pravah/graph';
import {
  assessment,
  personalWrites,
  roleIdentifier,
  type CheckContext,
} from '../context.js';

export function evaluate(context: CheckContext) {
  const writes = personalWrites(context);
  const missing = writes.filter(
    ({ routes }) =>
      !routes.some((route) =>
        context.inventory.writes.some(
          (record) =>
            ['create', 'update', 'upsert'].includes(record.operation) &&
            scopedTo(route, record.scopes) &&
            record.fields.some(
              (field) =>
                !record.clearedFields?.includes(field) &&
                /^(?:consent|purpose|processingpurpose|consentpurpose|consentpolicy)$/.test(
                  roleIdentifier(field),
                ),
            ),
        ),
      ),
  );
  return assessment(
    writes.length > 0,
    missing.map(({ write }) => write),
    'These request paths store personal fields without an observed consent or purpose record in the same handler. Review what is recorded for each collection purpose.',
  );
}
