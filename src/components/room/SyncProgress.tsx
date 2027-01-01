'use client';

import { useEffect, useState } from 'react';
import { SOCIAL_LINKS } from '@/constants';
import type { RoomApi } from './types';
import { SYNC_READY_MEASUREMENTS, SYNC_TARGET_MEASUREMENTS } from './types';

interface SyncProgressProps {
  room: RoomApi;
  systemStarted: boolean;
  starting: boolean;
  onStartSystem: () => void;
}

const PILL_COUNT = 8;
const MEASUREMENTS_PER_PILL = SYNC_TARGET_MEASUREMENTS / PILL_COUNT;

function OuterModal({ children }: { children: React.ReactNode }) {
  return (
    <div className="bs-fade-in fixed inset-0 z-50 flex flex-col items-center justify-center bg-neutral-950 backdrop-blur-sm">
      <div className="w-full max-w-md px-1">{children}</div>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bs-rise-in flex flex-col items-center justify-center rounded-md border border-neutral-800 bg-neutral-900 p-6 shadow-lg">
      {children}
    </div>
  );
}

export function SyncProgress({ room, systemStarted, starting, onStartSystem }: SyncProgressProps) {
  const measurementCount = room.syncStats.sampleCount;
  const calibrated = room.connectionState === 'connected' && measurementCount >= SYNC_READY_MEASUREMENTS;
  const [showComplete, setShowComplete] = useState(false);

  useEffect(() => {
    if (!calibrated) {
      setShowComplete(false);
      return;
    }
    const timer = window.setTimeout(() => setShowComplete(true), 100);
    return () => window.clearTimeout(timer);
  }, [calibrated]);

  const maxAttempts = room.maxReconnectAttempts;
  const connectionState = room.connectionState;
  const reconnectFailed = connectionState === 'error' && room.reconnectAttempt >= maxAttempts;
  const isReconnecting = connectionState === 'reconnecting';

  if (reconnectFailed) {
    return (
      <OuterModal>
        <Card>
          <div className="mb-2 flex size-6 items-center justify-center">
            <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" className="text-white">
              <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
          <h2 className="mb-1 text-base font-medium tracking-tight text-white">Failed to reconnect</h2>
          <p className="mb-5 text-center text-sm text-neutral-400">
            Unable to establish connection after {maxAttempts} attempts
          </p>
          <a
            href="/"
            className="bs-create-btn mt-4 w-full cursor-pointer rounded-full bg-primary px-5 py-2 text-center text-xs font-medium tracking-wide text-primary-foreground hover:shadow-lg hover:shadow-zinc-50/50"
          >
            Go to home
          </a>
          <p className="mt-[1.125rem] text-center text-xs text-neutral-500">
            Please check your connection and try again
          </p>
        </Card>
      </OuterModal>
    );
  }

  if (isReconnecting) {
    return (
      <OuterModal>
        <Card>
          <div className="mb-2 flex size-12 items-center justify-center">
            <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" className="text-primary">
              <circle cx="6" cy="12" r="2" fill="currentColor" className="bs-dot-pulse" />
              <circle cx="12" cy="12" r="2" fill="currentColor" className="bs-dot-pulse" style={{ animationDelay: '0.2s' }} />
              <circle cx="18" cy="12" r="2" fill="currentColor" className="bs-dot-pulse" style={{ animationDelay: '0.4s' }} />
            </svg>
          </div>
          <h2 className="mb-1 text-base font-medium tracking-tight text-white">Reconnecting...</h2>
          <p className="mb-5 text-center text-sm text-neutral-400">
            Attempt {Math.max(1, room.reconnectAttempt)} of {maxAttempts}
          </p>
          <p className="mt-[1.125rem] text-center text-xs text-neutral-500">
            {
              'You might have a spotty connection or a new deployment is in progress. If this issue persists, please report it on the '
            }
            <a
              href={SOCIAL_LINKS.discord}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary/75 underline"
            >
              Discord
            </a>
            .
          </p>
        </Card>
      </OuterModal>
    );
  }

  if (systemStarted) return null;

  if (showComplete) {
    const offset = room.syncStats.offsetMs;
    const rtt = room.syncStats.rttMs ?? 0;
    return (
      <OuterModal>
        <Card>
          <div className="bs-rise-in mb-3 flex h-12 w-12 items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-primary">
              <path d="M20 6L9 17L4 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h2 className="mb-1 text-base font-medium tracking-tight text-white">Synchronization Complete</h2>
          <p className="mb-5 text-center text-sm text-neutral-400">
            Your device is now synchronized with this room.
          </p>
          <button
            type="button"
            onClick={onStartSystem}
            disabled={starting}
            className="bs-create-btn mt-4 w-full cursor-pointer rounded-full bg-primary px-5 py-4 text-sm font-medium tracking-wide text-primary-foreground shadow-lg shadow-zinc-50/50 transition-shadow duration-500 hover:shadow-lg hover:shadow-zinc-50/50 disabled:cursor-not-allowed disabled:opacity-70 md:py-2 md:text-xs md:shadow-none md:hover:shadow-lg md:hover:shadow-zinc-50/50"
          >
            {starting ? 'Starting...' : 'Start System'}
          </button>
          <div className="bs-fade-in mt-4 flex justify-center gap-6 font-mono text-[11px] text-neutral-600">
            <span>
              RTT <span className="text-neutral-500">{rtt.toFixed(0)}ms</span>
            </span>
            <span>
              Offset{' '}
              <span className="text-neutral-500">
                {offset >= 0 ? '+' : ''}
                {offset.toFixed(1)}ms
              </span>
            </span>
          </div>
        </Card>
      </OuterModal>
    );
  }

  const counts = Math.min(measurementCount, SYNC_TARGET_MEASUREMENTS);
  const litPills = Math.min(PILL_COUNT, Math.floor(counts / MEASUREMENTS_PER_PILL));
  const rtt = room.syncStats.rttMs;
  const wsLabel =
    room.connectionState === 'connected'
      ? 'open'
      : room.connectionState === 'connecting'
        ? 'connecting'
        : room.connectionState === 'reconnecting'
          ? 'connecting'
          : 'closed';
  const wsRgb = wsLabel === 'open' ? '34,197,94' : wsLabel === 'connecting' ? '234,179,8' : '239,68,68';

  return (
    <OuterModal>
      <Card>
        <h2 className="relative mb-1 text-base font-medium tracking-tight text-white">
          <span className="absolute -left-5 top-1/2 flex size-2 -translate-y-1/2">
            {wsLabel !== 'closed' && (
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                style={{ backgroundColor: `rgb(${wsRgb})` }}
              />
            )}
            <span
              className="relative inline-flex size-2 rounded-full"
              style={{
                backgroundColor: `rgb(${wsRgb})`,
                boxShadow: `0 0 6px 1px rgba(${wsRgb},0.5)`,
                transition: 'background-color 0.4s ease, box-shadow 0.4s ease',
              }}
            />
          </span>
          Beatsync calibrating
        </h2>

        <p className="mb-5 text-center text-sm text-neutral-400">Synchronizing time...</p>

        <div className="mb-3 mt-4 flex w-full gap-2">
          {Array.from({ length: PILL_COUNT }, (_, i) => {
            const lit = litPills > i;
            return (
              <div
                key={i}
                className="h-[3px] flex-1 rounded-full"
                style={{
                  backgroundColor: lit ? '#ffffff' : 'rgba(255, 255, 255, 0.08)',
                  boxShadow: lit
                    ? '0 0 8px 2px rgba(255, 255, 255, 0.7), 0 0 20px 4px rgba(255, 255, 255, 0.25)'
                    : 'none',
                  transition: 'box-shadow 0.15s ease-out',
                }}
              />
            );
          })}
        </div>

        <div className="mt-3 w-full font-mono text-[10px] leading-relaxed text-neutral-500">
          <div className="flex justify-between">
            <span>measurements</span>
            <span className="text-neutral-400">
              {counts} / {SYNC_TARGET_MEASUREMENTS}
            </span>
          </div>
          <div className="flex justify-between">
            <span>rtt</span>
            <span className="text-neutral-400">{rtt === null ? '—' : `${rtt.toFixed(1)}ms`}</span>
          </div>
          <div className="flex justify-between">
            <span>offset</span>
            <span className="text-neutral-400">
              {room.syncStats.offsetMs >= 0 ? '+' : ''}
              {room.syncStats.offsetMs.toFixed(1)}ms
            </span>
          </div>
          <div className="flex justify-between">
            <span>audio</span>
            <span className="text-neutral-400">{room.audioStatus}</span>
          </div>
          <div className="flex justify-between">
            <span>ws</span>
            <span className="text-neutral-400">{wsLabel}</span>
          </div>
        </div>
      </Card>
    </OuterModal>
  );
}
