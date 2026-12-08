import { z } from 'zod';

export const fixCheckSchema = z.enum(['PV-01', 'PV-02', 'PV-03', 'PV-04']);
export type FixCheck = z.infer<typeof fixCheckSchema>;
export const fixEngineSchema = z.enum(['deterministic', 'ai']);
export type FixEngine = z.infer<typeof fixEngineSchema>;

export function fixEngine(env: NodeJS.ProcessEnv): FixEngine {
  const engine = fixEngineSchema.parse(
    env.PRAVAH_FIX_ENGINE ?? 'deterministic',
  );
  if (
    engine !== 'ai' ||
    !env.PRAVAH_FIX_PROVIDER ||
    env.PRAVAH_FIX_PROVIDER === 'none'
  )
    return 'deterministic';
  z.literal('openai').parse(env.PRAVAH_FIX_PROVIDER);
  return 'ai';
}
export interface FixConfig {
  model: string;
  effort: 'medium' | 'high';
  timeoutMs: number;
  tokenBudget: number;
}

const modelId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/);
const limit = z.coerce.number().int().positive();
export const effortFor = (check: FixCheck) =>
  check === 'PV-01' ? 'medium' : 'high';

export function fixConfig(check: FixCheck, env: NodeJS.ProcessEnv): FixConfig {
  const id = check.replace('-', '');
  const parsed = modelId.safeParse(
    env['PRAVAH_FIX_MODEL_' + id] ?? env.PRAVAH_FIX_MODEL,
  );
  if (!parsed.success)
    throw new Error('Set PRAVAH_FIX_MODEL to a valid Codex model identifier.');
  const long = effortFor(check) === 'high';
  const timeoutMs = limit
    .max(3_600_000)
    .safeParse(env.PRAVAH_FIX_TIMEOUT_MS ?? (long ? 900_000 : 420_000));
  const tokenBudget = limit
    .max(5_000_000)
    .safeParse(env.PRAVAH_FIX_TOKEN_BUDGET ?? (long ? 500_000 : 220_000));
  if (!timeoutMs.success || !tokenBudget.success)
    throw new Error(
      'Fix time and token budgets must be positive integers within the documented limits.',
    );
  return {
    model: parsed.data,
    effort: effortFor(check),
    timeoutMs: timeoutMs.data,
    tokenBudget: tokenBudget.data,
  };
}

export function fixBranch(check: FixCheck, sha: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha))
    throw new Error('Invalid base commit SHA.');
  return (
    'pravah/fix-' +
    fixCheckSchema.parse(check).toLowerCase() +
    '-' +
    sha.slice(0, 8)
  );
}
