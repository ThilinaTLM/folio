import { err } from './http.ts';
import type { Bindings } from '../env.ts';

/** Throws `rate_limited` when the binding says no. A no-op when the binding is absent (local dev, tests). */
export async function rateLimit(env: Bindings, key: string): Promise<void> {
  if (!env.RATE_LIMITER) return;
  try {
    const { success } = await env.RATE_LIMITER.limit({ key });
    if (!success) throw err('rate_limited', 'Too many attempts, try again in a minute');
  } catch (e) {
    if (e instanceof Error && e.name === 'FolioError') throw e;
    // binding failure: fail open
  }
}
