import {
  assessment,
  isPersonal,
  sinks,
  type CheckContext,
} from '../context.js';

export function evaluate(context: CheckContext) {
  const sdk = sinks(context, 'sdk');
  const flagged = sdk.filter((sink) => sink.observedFields.some(isPersonal));
  return assessment(
    sdk.length > 0,
    flagged.map((sink) => sink.evidence),
    'Personal fields were observed in calls to these SDKs: ' +
      [...new Set(flagged.map((sink) => sink.sink.service))].join(', ') +
      '. Review the processor, purpose, and minimum fields needed.',
  );
}
