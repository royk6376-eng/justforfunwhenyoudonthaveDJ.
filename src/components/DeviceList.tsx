'use client';

import { Crown, Monitor, Smartphone, Tablet, Shield, CheckCircle2, Loader2, VolumeX, AlertCircle } from 'lucide-react';
import type { DeviceInfo } from '@shared/protocol';

interface DeviceListProps {
  devices: DeviceInfo[];
  youId: string;
  isHost: boolean;
  hostOnlyControl: boolean;
  connected?: boolean;
  onToggleHostOnly: (enabled: boolean) => void;
}

function DeviceIcon({ type }: { type: DeviceInfo['deviceType'] }) {
  if (type === 'mobile') return <Smartphone className="h-4 w-4 text-slate-300" />;
  if (type === 'tablet') return <Tablet className="h-4 w-4 text-slate-300" />;
  return <Monitor className="h-4 w-4 text-slate-300" />;
}

function AudioStatusPill({ status }: { status: DeviceInfo['audioStatus'] }) {
  switch (status) {
    case 'ready':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
          <CheckCircle2 className="h-2.5 w-2.5" />
          Ready
        </span>
      );
    case 'loading':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
          <Loader2 className="h-2.5 w-2.5 animate-spin" />
          Loading
        </span>
      );
    case 'error':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 text-[10px] font-medium text-rose-300">
          <AlertCircle className="h-2.5 w-2.5" />
          Error
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-300">
          <VolumeX className="h-2.5 w-2.5" />
          Muted
        </span>
      );
  }
}

export function DeviceList({
  devices,
  youId,
  isHost,
  hostOnlyControl,
  connected = true,
  onToggleHostOnly,
}: DeviceListProps) {
  return (
    <div className="glass-panel rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Connected Devices</h2>
          <p className="text-xs text-slate-400">
            {devices.length} {devices.length === 1 ? 'speaker' : 'speakers'} in room
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300">
          {devices.length}
        </span>
      </div>

      {isHost && (
        <label className="flex items-center justify-between gap-2 rounded-xl bg-obsidian-950/60 border border-white/[0.06] px-3 py-2 cursor-pointer hover:border-white/[0.12] transition">
          <span className="flex items-center gap-2 text-xs text-slate-300">
            <Shield className="h-3.5 w-3.5 text-indigo-400" />
            Host-only controls
          </span>
          <input
            type="checkbox"
            checked={hostOnlyControl}
            disabled={!connected}
            onChange={(e) => onToggleHostOnly(e.target.checked)}
            className="h-4 w-4 rounded accent-cyan-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          />
        </label>
      )}

      {!isHost && hostOnlyControl && (
        <div className="flex items-center gap-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 px-3 py-2 text-[11px] text-indigo-200">
          <Shield className="h-3.5 w-3.5 shrink-0" />
          <span>Host controls playback in this room</span>
        </div>
      )}

      <div className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-0.5">
        {devices.map((device) => {
          const isYou = device.id === youId;
          return (
            <div
              key={device.id}
              className={`rounded-xl border px-3 py-2.5 transition ${
                isYou
                  ? 'bg-cyan-500/[0.07] border-cyan-500/25'
                  : 'bg-obsidian-950/50 border-white/[0.06]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="h-8 w-8 rounded-full flex items-center justify-center shrink-0 ring-2 ring-white/10"
                    style={{ backgroundColor: `${device.color}28` }}
                  >
                    <DeviceIcon type={device.deviceType} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-medium text-white truncate max-w-[140px]">
                        {device.username}
                      </span>
                      {device.isHost && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                          <Crown className="h-2.5 w-2.5" />
                          Host
                        </span>
                      )}
                      {isYou && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                          You
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 font-mono text-[11px] text-slate-400">
                      <span>{device.rttMs !== null ? `${Math.round(device.rttMs)}ms RTT` : 'syncing…'}</span>
                      {device.offsetMs !== null && (
                        <span className="opacity-70">
                          {device.offsetMs >= 0 ? '+' : ''}{Math.round(device.offsetMs)}ms
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <AudioStatusPill status={device.audioStatus} />
              </div>
            </div>
          );
        })}

        {devices.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-6">Waiting for devices to connect…</p>
        )}
      </div>
    </div>
  );
}
