import {
  assessment,
  isPersonal,
  sinks,
  type CheckContext,
} from '../context.js';

export function evaluate(context: CheckContext) {
  const loggers = sinks(context, 'logger');
  const flagged = loggers.filter((sink) =>
    sink.observedFields.some(isPersonal),
  );
  return assessment(
    loggers.length > 0,
    flagged.map((sink) => sink.evidence),
    'Logger calls carry fields classified as personal data. Review masking and redaction before these fields reach logs.',
  );
}
