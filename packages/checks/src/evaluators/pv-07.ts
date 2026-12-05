import { assessment, sinks, type CheckContext } from '../context.js';

export function evaluate(context: CheckContext) {
  const loggers = sinks(context, 'logger');
  const signal = context.inventory.signals.logRetention;
  return assessment(
    loggers.length > 0 || signal.present,
    signal.present ? [] : loggers.map((sink) => sink.evidence),
    'Logging is present and the scanner found no retention setting. Confirm the retention and deletion policy in the deployment environment.',
  );
}
