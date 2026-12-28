'use client';

import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { ClockSyncSnapshot } from '@/lib/clockSync';
import type { ConnectionState } from '@/hooks/useSyncRoom';

interface SyncStatusBadgeProps {
  connectionState: ConnectionState;
  syncStats: ClockSyncSnapshot;
  driftMs: number;
  reconnectAttempt?: number;
  maxReconnectAttempts?: number;
  onResync: () => void;
  onRetry?: () => void;
}

export function SyncStatusBadge({
  connectionState,
  syncStats,
  driftMs,
  reconnectAttempt = 0,
  maxReconnectAttempts = 8,
  onResync,
  onRetry,
}: SyncStatusBadgeProps) {
  const isConnected = connectionState === 'connected';
  const isOffline = connectionState === 'error';
  const isReconnecting = connectionState === 'reconnecting';

  const qualityStyle = isOffline
    ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
    : isReconnecting || connectionState === 'connecting'
      ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
      : syncStats.quality === 'excellent'
        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
        : syncStats.quality === 'good'
          ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
          : syncStats.quality === 'fair'
            ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            : 'border-slate-500/30 bg-slate-500/10 text-slate-300';

  const dotColor = isOffline
    ? 'bg-rose-400'
    : isReconnecting || connectionState === 'connecting'
      ? 'bg-amber-400 animate-pulse'
      : syncStats.quality === 'excellent'
        ? 'bg-emerald-400'
        : syncStats.quality === 'good'
          ? 'bg-cyan-400'
          : syncStats.quality === 'fair'
            ? 'bg-amber-400'
            : 'bg-slate-400 animate-pulse';

  const label = isOffline
    ? 'Offline · Retry'
    : isReconnecting
      ? reconnectAttempt > 0
        ? `Reconnecting ${reconnectAttempt}/${maxReconnectAttempts}`
        : 'Reconnecting'
      : connectionState === 'connecting'
        ? 'Connecting'
        : syncStats.quality === 'excellent'
          ? 'Locked'
          : syncStats.quality === 'good'
            ? 'Synced'
            : syncStats.quality === 'fair'
              ? 'High Ping'
              : 'Syncing';

  const title = isConnected
    ? 'Click to re-sync device clock via NTP ping burst'
    : isOffline
      ? 'Connection lost. Click to retry now.'
      : isReconnecting
        ? 'Retrying automatically with backoff. Click to retry now.'
        : 'Connecting to sync server…';

  const handleClick = () => {
    if (isConnected) {
      onResync();
    } else if (onRetry) {
      onRetry();
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={title}
      aria-label={title}
      className={`group inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition hover:brightness-110 active:scale-[0.98] ${qualityStyle}`}
    >
      <span className={`h-2 w-2 rounded-full ${dotColor}`} />
      {isConnected ? (
        <Wifi className="h-3.5 w-3.5 opacity-80" />
      ) : (
        <WifiOff className="h-3.5 w-3.5 opacity-80" />
      )}
      <span>{label}</span>
      {isConnected && syncStats.rttMs !== null && (
        <span className="font-mono text-[11px] opacity-85 border-l border-current/20 pl-2">
          {Math.round(syncStats.rttMs)}ms
        </span>
      )}
      {isConnected && Math.abs(driftMs) > 0 && (
        <span className="hidden sm:inline font-mono text-[11px] opacity-70">
          Δ{driftMs > 0 ? '+' : ''}{Math.round(driftMs)}ms
        </span>
      )}
      <RefreshCw className="h-3 w-3 opacity-50 transition-transform group-hover:rotate-180" />
    </button>
  );
}
