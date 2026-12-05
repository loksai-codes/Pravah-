import { z } from 'zod';
import {
  explainCommand,
  networkOff,
  workspaceRoots,
  workspaceTemp,
  workspaceEnvironment,
  type RunCommand,
} from '@pravah/verifier';
import type { FixConfig } from './config.js';

const usageEvent = z.object({
  type: z.literal('turn.completed'),
  usage: z.object({
    input_tokens: z.number().int().nonnegative(),
    output_tokens: z.number().int().nonnegative(),
  }),
});
const eventSchema = z.object({ type: z.string() });

export function codexArgs(cwd: string, config: FixConfig) {
  return [
    'exec',
    '--json',
    '--ephemeral',
    '--ignore-user-config',
    '--ignore-rules',
    '--disable',
    'hooks',
    '--disable',
    'plugins',
    '--disable',
    'apps',
    '--disable',
    'multi_agent',
    '--disable',
    'multi_agent_v2',
    '--sandbox',
    'workspace-write',
    '--cd',
    cwd,
    '--model',
    config.model,
    '-c',
    networkOff,
    '-c',
    workspaceRoots,
    ...workspaceTemp.flatMap((setting) => ['-c', setting]),
    '-c',
    'approval_policy="never"',
    '-c',
    'web_search="disabled"',
    '-c',
    'project_doc_max_bytes=0',
    '-c',
    'mcp_servers={}',
    '-c',
    'shell_environment_policy.inherit="core"',
    '-c',
    'shell_environment_policy.exclude=["*KEY*","*TOKEN*","*SECRET*","*PASSWORD*","*CREDENTIAL*"]',
    '-c',
    'model_reasoning_effort=' + JSON.stringify(config.effort),
    '-',
  ];
}

export async function runAgent(
  cwd: string,
  prompt: string,
  config: FixConfig,
  deadline: number,
  run: RunCommand,
  auth: NodeJS.ProcessEnv = process.env,
  executable = 'codex',
) {
  let tokens: number | null = null;
  let completed = 0;
  const result = await run({
    program: executable,
    args: codexArgs(cwd, config),
    cwd,
    timeoutMs: deadline - Date.now(),
    input: prompt,
    env: {
      ...workspaceEnvironment(cwd, auth),
      CODEX_HOME: auth.CODEX_HOME,
      CODEX_API_KEY: auth.CODEX_API_KEY,
      OPENAI_API_KEY: auth.OPENAI_API_KEY,
    },
    onLine(line) {
      let data: unknown;
      try {
        data = JSON.parse(line);
      } catch {
        return;
      }
      const event = eventSchema.safeParse(data);
      if (!event.success) return;
      if (event.data.type === 'turn.failed') return 'agent_failed';
      if (event.data.type !== 'turn.completed') return;
      const parsed = usageEvent.safeParse(data);
      if (!parsed.success) return 'invalid_token_usage';
      completed += 1;
      tokens =
        (tokens ?? 0) +
        parsed.data.usage.input_tokens +
        parsed.data.usage.output_tokens;
      if (tokens > config.tokenBudget) return 'token_budget';
    },
  });
  if (result.stopped === 'token_budget')
    return { tokens, reason: 'Codex exceeded the model token budget.' };
  if (result.stopped === 'invalid_token_usage')
    return { tokens, reason: 'Codex returned invalid token accounting.' };
  if (result.code !== 0 || result.stopped)
    return { tokens, reason: explainCommand('Codex', result) };
  if (completed !== 1 || !tokens)
    return {
      tokens,
      reason: 'Codex did not report one completed turn with token usage.',
    };
  return { tokens, reason: null };
}
