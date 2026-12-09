import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';

export interface Command {
  program: string;
  args: readonly string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  input?: string;
  capture?: boolean;
  captureTail?: boolean;
  onLine?: (line: string) => string | undefined;
}

export interface CommandResult {
  code: number | null;
  stdout: string;
  stopped?: string;
  outputTail?: string;
}

export type RunCommand = (command: Command) => Promise<CommandResult>;
const maxOutput = 8 * 1024 * 1024;
const maxLine = 1024 * 1024;

export const commandEnvironment = (
  source: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(source).filter(([key]) =>
      /^(?:PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|LANG|LC_ALL|PNPM_HOME|XDG_CACHE_HOME)$/i.test(
        key,
      ),
    ),
  );

function terminateTree(pid: number) {
  if (process.platform === 'win32') {
    const killer = spawn('taskkill.exe', ['/pid', String(pid), '/t', '/f'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    killer.on('error', () => {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        /* already exited */
      }
    });
  } else {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      /* already exited */
    }
  }
}

export const runCommand: RunCommand = async (command) => {
  if (command.timeoutMs <= 0)
    return { code: null, stdout: '', stopped: 'timeout' };
  return new Promise((resolve) => {
    const child = spawn(command.program, [...command.args], {
      cwd: command.cwd,
      env: command.env,
      detached: process.platform !== 'win32',
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    });
    let bytes = 0;
    let stdout = '';
    let pending = '';
    let stopped: string | undefined;
    const decoder = new StringDecoder('utf8');
    let tailOutput = Buffer.alloc(0);
    const tailBytes = 8192;
    function collectTail(chunk: Buffer) {
      if (!command.captureTail) return;
      tailOutput = Buffer.concat([tailOutput, chunk]).subarray(-tailBytes);
    }

    function stop(reason: string) {
      if (stopped) return;
      stopped = reason;
      if (child.pid) terminateTree(child.pid);
    }

    function lines(text: string, flush = false) {
      if (!command.onLine || stopped) return;
      pending += text;
      const completed = pending.split('\n');
      pending = completed.pop() ?? '';
      if (flush && pending) completed.push(pending);
      for (const line of completed) {
        if (line.length > maxLine) stop('output_limit');
        else {
          const reason = command.onLine(line.trimEnd());
          if (reason) stop(reason);
        }
        if (stopped) break;
      }
      if (pending.length > maxLine) stop('output_limit');
    }

    const timer = setTimeout(() => stop('timeout'), command.timeoutMs);
    const cancel = () => stop('interrupted');
    process.on('SIGINT', cancel);
    process.on('SIGTERM', cancel);
    child.stdout.on('data', (chunk: Buffer) => {
      collectTail(chunk);
      if (stopped) return;
      const text = decoder.write(chunk);
      if (command.capture) {
        bytes += chunk.length;
        if (bytes > maxOutput) stop('output_limit');
        else stdout += text;
      }
      lines(text);
    });
    // Drain stderr without returning tool output that may contain repository data.
    child.stderr.on('data', collectTail);
    child.stdin.on('error', () => {
      /* the child can exit before consuming the prompt */
    });
    child.on('error', () => {
      stopped ??= 'spawn_failed';
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      process.off('SIGINT', cancel);
      process.off('SIGTERM', cancel);
      const tail = decoder.end();
      lines(tail, true);
      if (command.capture && !stopped) stdout += tail;
      resolve({
        code,
        stdout,
        stopped,
        ...(command.captureTail && (code !== 0 || stopped)
          ? { outputTail: tailOutput.toString('utf8') }
          : {}),
      });
    });
    child.stdin.end(command.input);
  });
};
