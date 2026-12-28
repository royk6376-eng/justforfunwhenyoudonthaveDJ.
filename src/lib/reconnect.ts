export interface ReconnectPolicy {
  /** Delay before the first retry (ms). */
  baseDelayMs: number;
  /** Upper bound for any retry delay, including jitter (ms). */
  maxDelayMs: number;
  /** Exponential growth factor between attempts. */
  factor: number;
  /** Fraction of the capped delay used as +/- jitter (0..1). */
  jitterRatio: number;
  /** Maximum number of consecutive automatic retries before entering the Offline state. */
  maxAttempts: number;
  /** Maximum time to wait for a WebSocket handshake to reach OPEN (ms). */
  connectTimeoutMs: number;
}

export const DEFAULT_RECONNECT_POLICY: ReconnectPolicy = {
  baseDelayMs: 800,
  maxDelayMs: 15000,
  factor: 2,
  jitterRatio: 0.25,
  maxAttempts: 8,
  connectTimeoutMs: 12000,
};

/**
 * Exponential backoff with bounded jitter.
 * `attempt` is the 1-based retry number (first automatic retry = 1).
 * The returned delay never exceeds policy.maxDelayMs.
 */
export function computeBackoffDelay(
  attempt: number,
  policy: ReconnectPolicy = DEFAULT_RECONNECT_POLICY,
  random: () => number = Math.random
): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const exponential = policy.baseDelayMs * Math.pow(policy.factor, safeAttempt - 1);
  const capped = Math.min(policy.maxDelayMs, Math.max(0, exponential));
  const jitterRatio = Math.min(1, Math.max(0, policy.jitterRatio));
  const rand = Math.min(1, Math.max(0, random()));
  const jitter = capped * jitterRatio * (rand * 2 - 1);
  return Math.round(Math.max(0, Math.min(policy.maxDelayMs, capped + jitter)));
}

/**
 * Whether another automatic retry should be scheduled after `failedAttempts`
 * consecutive failures. Attempts 1..maxAttempts are allowed.
 */
export function shouldAttemptReconnect(
  failedAttempts: number,
  policy: ReconnectPolicy = DEFAULT_RECONNECT_POLICY
): boolean {
  return failedAttempts >= 1 && failedAttempts <= policy.maxAttempts;
}
