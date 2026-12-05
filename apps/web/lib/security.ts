import { z } from 'zod';

export const recordId = z.string().regex(/^[a-z0-9-]{1,64}$/);
export const pageFormat = z.enum(['html', 'json']);
export const origin = () => new URL(z.string().url().parse(process.env.AUTH_URL)).origin;
const windows = new Map<string, { until: number; count: number }>();
let sweepAt = 0;
export function allowRequest(key: string, limit: number, now = Date.now()) {
  if (now >= sweepAt) {
    for (const [id, value] of windows) if (now >= value.until) windows.delete(id);
    sweepAt = now + 60_000;
  }
  const window = windows.get(key);
  if (!window || now >= window.until) {
    if (windows.size >= 10_000) return false;
    windows.set(key, { until: now + 60_000, count: 1 });
    return true;
  }
  return ++window.count <= limit;
}
