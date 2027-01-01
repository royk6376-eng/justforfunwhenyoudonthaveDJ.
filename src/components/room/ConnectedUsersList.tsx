'use client';

import { Crown, Navigation, Users } from 'lucide-react';
import type { DeviceInfo } from '@shared/protocol';
import type { RoomApi } from './types';

function initials(username: string): string {
  const parts = username.split(/[-_\s]+/).filter(Boolean);
  const letters = parts.map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  return letters || username.slice(0, 2).toUpperCase();
}

function ConnectedUserItem({
  device,
  isCurrentUser,
  isCreator,
}: {
  device: DeviceInfo;
  isCurrentUser: boolean;
  isCreator: boolean;
}) {
  const color = isCreator ? 'bg-sky-500/10' : isCurrentUser ? 'bg-primary-400/10' : 'bg-transparent';
  const badgeClass = isCreator
    ? 'border-transparent bg-sky-600 text-sky-50'
    : isCurrentUser
      ? 'border-transparent bg-primary-600 text-primary-50'
      : 'border-neutral-800 text-white';
  const badgeLabel = isCreator ? 'Creator' : isCurrentUser ? 'You' : 'Connected';

  return (
    <div
      className={`flex items-center gap-2 rounded-md p-1.5 text-sm transition-all duration-300 ${color}`}
      title={`${device.username} · ${device.deviceType}${device.rttMs !== null ? ` · RTT ${device.rttMs.toFixed(0)}ms` : ''}`}
    >
      <div className="relative shrink-0">
        <div className="relative flex h-8 w-8 shrink-0 overflow-hidden rounded-full">
          <div
            className={`flex size-full items-center justify-center rounded-full text-xs font-medium text-white ${
              isCurrentUser ? 'bg-primary-600' : 'bg-neutral-600'
            }`}
          >
            {initials(device.username)}
          </div>
        </div>
        {isCreator && (
          <div className="absolute -right-0.5 -top-1 rounded-full bg-yellow-500 p-0.5">
            <Crown className="h-2.5 w-2.5 text-yellow-900" fill="currentColor" />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="truncate text-xs font-medium">
          <span>{device.username}</span>
        </div>
      </div>
      <span
        className={`ml-auto inline-flex h-5 min-w-[60px] shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-md border px-2 text-center text-xs font-medium ${badgeClass}`}
      >
        {badgeLabel}
      </span>
    </div>
  );
}

export function ConnectedUsersList({ room }: { room: RoomApi }) {
  const devices = room.devices;
  const hostId = devices.find((d) => d.isHost)?.id ?? null;

  return (
    <div>
      <div className="flex items-center justify-between px-4 pt-3">
        <div className="flex items-center gap-2 text-neutral-500">
          <Users className="h-3.5 w-3.5" />
          <h2 className="text-xs font-medium uppercase tracking-wider">Connected Users</h2>
        </div>
        <div className="flex items-center gap-2">
          <Navigation
            className="h-3 w-3 text-neutral-400 transition-colors hover:text-white"
            aria-label="Devices report their connection type and latency"
          />
          <span className="inline-flex w-fit shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-md border border-neutral-800 px-2 py-0.5 text-xs font-medium text-white">
            {devices.length}
          </span>
        </div>
      </div>

      <div className="px-4 pb-3">
        {devices.length === 0 ? (
          <div className="py-8 text-center text-xs text-neutral-500">No other users connected</div>
        ) : (
          <div className="relative mt-2.5">
            <div className="-mx-1 space-y-1 overflow-y-auto">
              {devices.map((device) => {
                const isCurrentUser = device.id === room.youId;
                const isCreator = device.id === hostId;
                return (
                  <ConnectedUserItem
                    key={device.id}
                    device={device}
                    isCurrentUser={isCurrentUser}
                    isCreator={isCreator}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
