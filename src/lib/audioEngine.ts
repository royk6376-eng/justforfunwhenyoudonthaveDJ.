import type { AudioReadyStatus, PlaybackState, Track } from '@shared/protocol';
import { ClockSyncEstimator } from './clockSync';
import { resolveTrackUrl } from './config';

interface AudioEngineCallbacks {
  onStatusChange?: (status: AudioReadyStatus, detail?: string) => void;
  onDurationDetected?: (trackId: string, durationSec: number) => void;
  onTrackEnded?: (trackId: string) => void;
  onDriftSample?: (driftMs: number) => void;
}

/**
 * Sample-accurate Web Audio API playback scheduler with NTP server-time alignment,
 * automatic drift correction, manual latency calibration, and AnalyserNode visualizer access.
 */
export class SyncAudioEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;

  private bufferCache = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();

  private currentPlayback: PlaybackState | null = null;
  private currentTrackId: string | null = null;
  private loadGeneration = 0;

  // Accurate tracking of the running buffer source position
  private sourceAnchorTrackSec = 0;
  private sourceAnchorCtxTime = 0;
  private sourcePlaybackRate = 1.0;
  private isSourceRunning = false;

  private volume = 0.85;
  private muted = false;
  private calibrationOffsetMs = 0; // -200 to +200 ms

  private driftTimer: number | null = null;
  private status: AudioReadyStatus = 'suspended';

  constructor(
    private clock: ClockSyncEstimator,
    private callbacks: AudioEngineCallbacks = {}
  ) {}

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.setStatus('error', 'Web Audio API is not supported in this browser.');
        return null;
      }
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.muted ? 0 : this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.ctx.addEventListener('statechange', () => {
        if (!this.ctx) return;
        if (this.ctx.state === 'running' && this.status === 'suspended') {
          this.setStatus('ready');
          if (this.currentPlayback && this.currentPlayback.status === 'playing') {
            this.schedulePlayback(this.currentPlayback);
          }
        } else if (this.ctx.state === 'suspended') {
          this.setStatus('suspended');
        }
      });
    }
    return this.ctx;
  }

  private setStatus(status: AudioReadyStatus, detail?: string): void {
    if (this.status === status && !detail) return;
    this.status = status;
    this.callbacks.onStatusChange?.(status, detail);
  }

  getStatus(): AudioReadyStatus {
    return this.status;
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  getAudioContextState(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  /** Estimated audio output latency in milliseconds (0 when unknown). */
  getOutputLatencyMs(): number {
    if (!this.ctx) return 0;
    const ctxWithLatency = this.ctx as AudioContext & { outputLatency?: number };
    const latency = ctxWithLatency.outputLatency ?? (this.ctx as AudioContext & { baseLatency?: number }).baseLatency ?? 0;
    return Number.isFinite(latency) ? latency * 1000 : 0;
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        this.setStatus('ready');
        if (this.currentPlayback && this.currentPlayback.status === 'playing') {
          this.schedulePlayback(this.currentPlayback);
        }
        return true;
      }
    } catch {
      this.setStatus('suspended');
    }
    return false;
  }

  setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, nextVolume));
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setCalibrationOffsetMs(offsetMs: number): void {
    this.calibrationOffsetMs = Math.max(-250, Math.min(250, offsetMs));
    if (this.currentPlayback && this.currentPlayback.status === 'playing' && this.ctx?.state === 'running') {
      this.schedulePlayback(this.currentPlayback);
    }
  }

  pruneCache(validTrackIds: Set<string>): void {
    for (const id of this.bufferCache.keys()) {
      if (!validTrackIds.has(id)) {
        this.bufferCache.delete(id);
      }
    }
  }

  async preloadTrack(track: Track): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(track.id);
    if (cached) return cached;

    const inflight = this.loadingPromises.get(track.id);
    if (inflight) return inflight;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const promise = (async () => {
      try {
        const res = await fetch(resolveTrackUrl(track.urlPath));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.bufferCache.set(track.id, decoded);
        if (Math.abs(decoded.duration - track.durationSec) > 0.25) {
          this.callbacks.onDurationDetected?.(track.id, decoded.duration);
        }
        return decoded;
      } catch (err) {
        console.error('[SyncBeat Audio] Failed to load/decode track:', track.title, err);
        this.setStatus('error', `Could not decode "${track.title}"`);
        return null;
      } finally {
        this.loadingPromises.delete(track.id);
      }
    })();

    this.loadingPromises.set(track.id, promise);
    return promise;
  }

  async applyPlaybackState(playback: PlaybackState, tracks: Track[]): Promise<void> {
    this.currentPlayback = playback;

    if (!playback.trackId || playback.status === 'idle') {
      this.stopSource();
      this.currentTrackId = null;
      this.stopDriftMonitor();
      return;
    }

    const track = tracks.find((t) => t.id === playback.trackId);
    if (!track) {
      this.stopSource();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const generation = ++this.loadGeneration;
    let buffer = this.bufferCache.get(track.id) ?? null;

    if (!buffer) {
      this.stopSource();
      this.setStatus('loading');
      buffer = await this.preloadTrack(track);
      if (generation !== this.loadGeneration) return; // Superseded by newer state
      if (!buffer) return;
    }

    this.currentTrackId = track.id;

    if (playback.status === 'paused') {
      this.stopSource();
      this.stopDriftMonitor();
      this.setStatus(ctx.state === 'running' ? 'ready' : 'suspended');
      return;
    }

    if (playback.status === 'playing') {
      if (ctx.state === 'suspended') {
        // Attempt silent resume; if blocked by autoplay policy, prompt user
        try {
          await ctx.resume();
        } catch {
          // Expected when not triggered by user gesture
        }
      }
      if (generation !== this.loadGeneration) return;

      if (ctx.state !== 'running') {
        this.setStatus('suspended');
        return;
      }

      this.setStatus('ready');
      this.schedulePlayback(playback);
      this.startDriftMonitor();
    }
  }

  private schedulePlayback(playback: PlaybackState): void {
    const ctx = this.ctx;
    const gain = this.gainNode;
    if (!ctx || !gain || !playback.trackId) return;

    const buffer = this.bufferCache.get(playback.trackId);
    if (!buffer) return;

    this.stopSource();

    const serverNowMs = this.clock.getEstimatedServerNow();
    // Negative calibration advances playback (helps compensate late Bluetooth speakers)
    const effectiveAnchorServerMs = playback.anchorServerTimeMs + this.calibrationOffsetMs;
    const deltaSec = (effectiveAnchorServerMs - serverNowMs) / 1000;

    let startWhenCtx = ctx.currentTime;
    let startOffsetSec = playback.trackPositionSec;

    if (deltaSec > 0.005) {
      // Scheduled in the future — align start time precisely on the hardware audio clock
      startWhenCtx = ctx.currentTime + deltaSec;
    } else {
      // Anchor already passed (late join or network delay) — jump ahead to live position
      const leadInSec = 0.02;
      const elapsedSec = (-deltaSec + leadInSec) * playback.playbackRate;
      startWhenCtx = ctx.currentTime + leadInSec;
      startOffsetSec = playback.trackPositionSec + elapsedSec;
    }

    if (startOffsetSec >= buffer.duration - 0.05) {
      this.isSourceRunning = false;
      this.callbacks.onTrackEnded?.(playback.trackId);
      return;
    }

    const clampedOffset = Math.max(0, startOffsetSec);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playback.playbackRate;
    source.connect(gain);

    const trackId = playback.trackId;
    source.onended = () => {
      if (this.activeSource !== source) return;
      this.activeSource = null;
      this.isSourceRunning = false;
      this.callbacks.onTrackEnded?.(trackId);
    };

    source.start(startWhenCtx, clampedOffset);

    this.activeSource = source;
    this.sourceAnchorTrackSec = clampedOffset;
    this.sourceAnchorCtxTime = startWhenCtx;
    this.sourcePlaybackRate = playback.playbackRate;
    this.isSourceRunning = true;
  }

  private stopSource(): void {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }
    this.isSourceRunning = false;
  }

  private getActualSourcePositionSec(): number {
    if (!this.ctx || !this.isSourceRunning) return 0;
    const elapsed = this.ctx.currentTime - this.sourceAnchorCtxTime;
    if (elapsed <= 0) return this.sourceAnchorTrackSec;
    return this.sourceAnchorTrackSec + elapsed * this.sourcePlaybackRate;
  }

  private getExpectedPositionSec(serverNowMs: number): number {
    const pb = this.currentPlayback;
    if (!pb) return 0;
    if (pb.status !== 'playing') return pb.trackPositionSec;
    const effectiveAnchorMs = pb.anchorServerTimeMs + this.calibrationOffsetMs;
    const elapsedSec = ((serverNowMs - effectiveAnchorMs) / 1000) * pb.playbackRate;
    return elapsedSec > 0 ? pb.trackPositionSec + elapsedSec : pb.trackPositionSec;
  }

  /**
   * Returns current smooth playhead position in seconds for UI rendering.
   */
  getDisplayPositionSec(tracks: Track[]): number {
    const pb = this.currentPlayback;
    if (!pb || !pb.trackId) return 0;
    const track = tracks.find((t) => t.id === pb.trackId);
    const buffer = this.bufferCache.get(pb.trackId);
    const maxDur = buffer?.duration || track?.durationSec || Number.POSITIVE_INFINITY;

    if (pb.status !== 'playing') {
      return Math.max(0, Math.min(pb.trackPositionSec, maxDur));
    }

    const serverNow = this.clock.getEstimatedServerNow();
    const expected = this.getExpectedPositionSec(serverNow);
    return Math.max(0, Math.min(expected, maxDur));
  }

  private startDriftMonitor(): void {
    this.stopDriftMonitor();
    this.driftTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.activeSource || !this.isSourceRunning) return;
      if (!this.currentPlayback || this.currentPlayback.status !== 'playing') return;

      const nowCtx = this.ctx.currentTime;
      // Don't check drift before the scheduled start moment has elapsed
      if (nowCtx < this.sourceAnchorCtxTime + 0.1) return;

      const actual = this.getActualSourcePositionSec();
      const expected = this.getExpectedPositionSec(this.clock.getEstimatedServerNow());
      const driftMs = (actual - expected) * 1000;

      this.callbacks.onDriftSample?.(Math.round(driftMs * 10) / 10);

      // Update anchor before altering playbackRate so future comparisons stay exact
      this.sourceAnchorTrackSec = actual;
      this.sourceAnchorCtxTime = nowCtx;

      if (Math.abs(driftMs) > 180) {
        // Large drift: clean hard resync
        this.schedulePlayback(this.currentPlayback);
      } else if (Math.abs(driftMs) > 35) {
        // Small drift: subtle pitch-imperceptible rate nudge
        const targetRate = driftMs > 0 ? 0.985 : 1.015;
        this.sourcePlaybackRate = targetRate;
        this.activeSource.playbackRate.setValueAtTime(targetRate, nowCtx);
      } else if (this.sourcePlaybackRate !== this.currentPlayback.playbackRate) {
        this.sourcePlaybackRate = this.currentPlayback.playbackRate;
        this.activeSource.playbackRate.setValueAtTime(this.sourcePlaybackRate, nowCtx);
      }
    }, 1000);
  }

  private stopDriftMonitor(): void {
    if (this.driftTimer !== null) {
      window.clearInterval(this.driftTimer);
      this.driftTimer = null;
    }
  }

  destroy(): void {
    this.stopDriftMonitor();
    this.stopSource();
    this.bufferCache.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
