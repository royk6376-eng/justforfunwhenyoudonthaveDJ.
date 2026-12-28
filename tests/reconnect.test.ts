import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RECONNECT_POLICY,
  computeBackoffDelay,
  shouldAttemptReconnect,
} from '../src/lib/reconnect';

test('backoff grows exponentially without jitter and caps at maxDelayMs', () => {
  const noJitter = () => 0.5;
  const policy = DEFAULT_RECONNECT_POLICY;
  assert.equal(computeBackoffDelay(1, policy, noJitter), 800);
  assert.equal(computeBackoffDelay(2, policy, noJitter), 1600);
  assert.equal(computeBackoffDelay(3, policy, noJitter), 3200);
  assert.equal(computeBackoffDelay(4, policy, noJitter), 6400);
  assert.equal(computeBackoffDelay(5, policy, noJitter), 12800);
  assert.equal(computeBackoffDelay(6, policy, noJitter), 15000);
  assert.equal(computeBackoffDelay(50, policy, noJitter), 15000);
});

test('backoff applies bounded jitter and never exceeds the cap', () => {
  const policy = DEFAULT_RECONNECT_POLICY;
  // First retry: 800ms +/- 25% => 600..1000
  assert.equal(computeBackoffDelay(1, policy, () => 0), 600);
  assert.equal(computeBackoffDelay(1, policy, () => 1), 1000);
  assert.equal(computeBackoffDelay(1, policy, () => 0.75), 900);
  // Near the cap, jitter still stays within [0, maxDelayMs]
  for (let attempt = 1; attempt <= 30; attempt++) {
    for (const r of [0, 0.1, 0.5, 0.9, 1]) {
      const delay = computeBackoffDelay(attempt, policy, () => r);
      assert.ok(delay >= 0, `delay >= 0 for attempt ${attempt}`);
      assert.ok(delay <= policy.maxDelayMs, `delay <= max for attempt ${attempt}: ${delay}`);
    }
  }
  assert.equal(computeBackoffDelay(10, policy, () => 1), 15000);
});

test('backoff handles invalid attempts and custom policy', () => {
  const policy = { ...DEFAULT_RECONNECT_POLICY, baseDelayMs: 100, maxDelayMs: 500, factor: 3, jitterRatio: 0 };
  assert.equal(computeBackoffDelay(0, policy, () => 0.5), 100);
  assert.equal(computeBackoffDelay(1, policy, () => 0.5), 100);
  assert.equal(computeBackoffDelay(2, policy, () => 0.5), 300);
  assert.equal(computeBackoffDelay(3, policy, () => 0.5), 500);
  assert.equal(computeBackoffDelay(-5, policy, () => 0.5), 100);
});

test('max retry attempts stop the automatic reconnect loop', () => {
  const policy = DEFAULT_RECONNECT_POLICY;
  assert.equal(shouldAttemptReconnect(0, policy), false);
  for (let attempt = 1; attempt <= policy.maxAttempts; attempt++) {
    assert.equal(shouldAttemptReconnect(attempt, policy), true);
  }
  assert.equal(shouldAttemptReconnect(policy.maxAttempts + 1, policy), false);
  assert.equal(shouldAttemptReconnect(100, policy), false);
  assert.ok(policy.connectTimeoutMs > 0);
});
