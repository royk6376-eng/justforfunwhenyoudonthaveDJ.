export interface SyncSample {
  rttMs: number;
  offsetMs: number;
  receivedAt: number;
}

export type SyncQuality = 'syncing' | 'excellent' | 'good' | 'fair';

export interface ClockSyncSnapshot {
  offsetMs: number;
  rttMs: number | null;
  sampleCount: number;
  quality: SyncQuality;
}

/**
 * High-resolution monotonic epoch timestamp in milliseconds.
 * Avoids sudden jumps if the OS adjusts the wall clock mid-session.
 */
export function localNowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.timeOrigin === 'number') {
    return performance.timeOrigin + performance.now();
  }
  return Date.now();
}

/**
 * NTP-style clock synchronization estimator.
 *
 * Formulas per ping/pong round trip:
 *   t0 = client send time
 *   t1 = server receive time
 *   t2 = server transmit time
 *   t3 = client receive time
 *   rtt    = (t3 - t0) - (t2 - t1)
 *   offset = ((t1 - t0) + (t2 - t3)) / 2
 *
 * Estimated server time = localNowMs() + offsetMs.
 * Filters out high-RTT network spikes by keeping the lowest-RTT subset and
 * taking their median offset.
 */
export class ClockSyncEstimator {
  private samples: SyncSample[] = [];
  private readonly maxSamples = 20;
  private offsetMs = 0;
  private rttMs: number | null = null;

  constructor(private readonly now: () => number = localNowMs) {}

  reset(): void {
    this.samples = [];
    this.offsetMs = 0;
    this.rttMs = null;
  }

  recordPong(clientTime: number, serverReceiveTime: number, serverTransmitTime: number): ClockSyncSnapshot {
    const t3 = this.now();
    const serverProcessing = Math.max(0, serverTransmitTime - serverReceiveTime);
    const rttMs = Math.max(0, t3 - clientTime - serverProcessing);
    const offsetMs = (serverReceiveTime - clientTime + (serverTransmitTime - t3)) / 2;

    // Discard implausible outlier spikes (> 5s RTT)
    if (Number.isFinite(rttMs) && Number.isFinite(offsetMs) && rttMs < 5000) {
      this.samples.push({ rttMs, offsetMs, receivedAt: t3 });
      if (this.samples.length > this.maxSamples) {
        this.samples.shift();
      }
      this.recompute();
    }

    return this.getSnapshot();
  }

  private recompute(): void {
    if (this.samples.length === 0) return;

    // Rank by lowest RTT to minimize asymmetric jitter bias
    const sortedByRtt = [...this.samples].sort((a, b) => a.rttMs - b.rttMs);
    const keepCount = Math.max(1, Math.min(6, Math.ceil(sortedByRtt.length * 0.5)));
    const best = sortedByRtt.slice(0, keepCount);

    const offsets = best.map((s) => s.offsetMs).sort((a, b) => a - b);
    const mid = Math.floor(offsets.length / 2);
    const medianOffset =
      offsets.length % 2 === 0 ? (offsets[mid - 1] + offsets[mid]) / 2 : offsets[mid];

    const avgRtt = best.reduce((sum, s) => sum + s.rttMs, 0) / best.length;

    // Smooth large step transitions once established, snap quickly during initial sync
    if (this.samples.length <= 4) {
      this.offsetMs = medianOffset;
    } else {
      const delta = medianOffset - this.offsetMs;
      this.offsetMs = Math.abs(delta) > 80 ? medianOffset : this.offsetMs + delta * 0.35;
    }
    this.rttMs = avgRtt;
  }

  getEstimatedServerNow(): number {
    return this.now() + this.offsetMs;
  }

  getSnapshot(): ClockSyncSnapshot {
    let quality: SyncQuality = 'syncing';
    if (this.rttMs !== null && this.samples.length > 0) {
      if (this.rttMs <= 45) quality = 'excellent';
      else if (this.rttMs <= 110) quality = 'good';
      else quality = 'fair';
    }
    return {
      offsetMs: Math.round(this.offsetMs * 10) / 10,
      rttMs: this.rttMs !== null ? Math.round(this.rttMs * 10) / 10 : null,
      sampleCount: this.samples.length,
      quality,
    };
  }
}
