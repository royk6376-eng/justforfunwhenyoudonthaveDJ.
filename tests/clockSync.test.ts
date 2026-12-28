import test from 'node:test';
import assert from 'node:assert/strict';
import { ClockSyncEstimator } from '../src/lib/clockSync';

function makeClock() {
  let now = 1000;
  const clock = new ClockSyncEstimator(() => now);
  return {
    clock,
    setNow: (value: number) => {
      now = value;
    },
  };
}

/** Adds a sample with a known true offset and symmetric RTT. */
function addSample(
  clock: ClockSyncEstimator,
  setNow: (v: number) => void,
  baseNow: number,
  rttMs: number,
  trueOffsetMs: number
) {
  setNow(baseNow);
  const half = rttMs / 2;
  const serverReceive = baseNow + half + trueOffsetMs;
  const serverTransmit = serverReceive;
  setNow(baseNow + rttMs);
  return clock.recordPong(baseNow, serverReceive, serverTransmit);
}

test('computes RTT and clock offset from a ping/pong exchange', () => {
  let t = 1000;
  const clock = new ClockSyncEstimator(() => t);
  // 20ms forward, 2ms server processing, 18ms return, true offset +5000ms
  t = 1040;
  const snap = clock.recordPong(1000, 6020, 6022);
  assert.equal(snap.sampleCount, 1);
  assert.equal(snap.rttMs, 38);
  // (5020 + 4982) / 2 = 5001 (asymmetry 20ms vs 18ms produces 1ms error)
  assert.equal(snap.offsetMs, 5001);
  assert.equal(snap.quality, 'excellent');
  assert.equal(clock.getEstimatedServerNow(), 6041);
});

test('quality tiers follow RTT thresholds', () => {
  const cases: Array<[number, string]> = [
    [30, 'excellent'],
    [45, 'excellent'],
    [80, 'good'],
    [110, 'good'],
    [180, 'fair'],
  ];
  for (const [rtt, quality] of cases) {
    const { clock, setNow } = makeClock();
    const snap = addSample(clock, setNow, 1000, rtt, 250);
    assert.equal(snap.quality, quality, `rtt ${rtt}`);
    assert.ok(Math.abs(snap.offsetMs - 250) <= 0.1, `offset for rtt ${rtt}`);
  }
});

test('rejects implausible outlier spikes (>5s RTT)', () => {
  const { clock, setNow } = makeClock();
  setNow(1000);
  // t3=7000 => rtt ~6000ms > 5000ms
  setNow(7000);
  const snap = clock.recordPong(1000, 1800, 1800);
  assert.equal(snap.sampleCount, 0);
  assert.equal(snap.rttMs, null);
  assert.equal(snap.quality, 'syncing');
});

test('uses lowest-RTT samples and ignores high-RTT outliers', () => {
  const { clock, setNow } = makeClock();
  addSample(clock, setNow, 1000, 10, 100);
  addSample(clock, setNow, 2000, 12, 102);
  addSample(clock, setNow, 3000, 20, 104);
  const snap = addSample(clock, setNow, 4000, 300, 999);
  // Lowest-RTT half of 4 samples is [10, 12] -> median offset 101 and avg RTT 11ms
  assert.equal(snap.offsetMs, 101);
  assert.equal(snap.quality, 'excellent');
});

test('reset clears samples and offset', () => {
  const { clock, setNow } = makeClock();
  const snap = addSample(clock, setNow, 1000, 20, 5000);
  assert.equal(snap.sampleCount, 1);
  assert.equal(snap.offsetMs, 5000);
  clock.reset();
  const resetSnap = clock.getSnapshot();
  assert.equal(resetSnap.sampleCount, 0);
  assert.equal(resetSnap.rttMs, null);
  assert.equal(resetSnap.offsetMs, 0);
  assert.equal(resetSnap.quality, 'syncing');
});
