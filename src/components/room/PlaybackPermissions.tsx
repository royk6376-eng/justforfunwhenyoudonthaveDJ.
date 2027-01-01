'use client';

import { Crown, Play, Users } from 'lucide-react';
import type { RoomApi } from './types';

export function PlaybackPermissions({ room }: { room: RoomApi }) {
  const isAdminOnly = room.hostOnlyControl;
  const isHost = room.isHost;

  const handleToggle = () => {
    if (!isHost) return;
    room.toggleHostOnly(!isAdminOnly);
  };

  return (
    <div>
      <div className="flex items-center justify-between px-4 pt-3">
        <h2 className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-neutral-500">
          <Play className="h-3.5 w-3.5" />
          <span>Playback Permissions</span>
        </h2>
      </div>

      <div className="px-4 pb-3">
        <button
          type="button"
          onClick={handleToggle}
          disabled={!isHost}
          title={isHost ? undefined : 'Only the host can change playback permissions'}
          className={`relative mt-2.5 flex h-8 w-full rounded-lg bg-neutral-800 p-0.5 focus:outline-none ${
            isHost ? 'cursor-pointer' : 'opacity-75'
          }`}
        >
          <div
            className={`absolute inset-y-0.5 w-1/2 rounded-lg transition-all duration-300 ${
              isAdminOnly ? 'translate-x-[calc(100%-4px)] bg-yellow-600' : 'translate-x-0 bg-green-600'
            }`}
          />
          <div
            className={`relative z-10 flex h-full flex-1 items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-200 ${
              !isAdminOnly ? 'text-white' : 'text-neutral-400'
            }`}
          >
            <Users className="h-3 w-3" />
            <span>Everyone</span>
          </div>
          <div
            className={`relative z-10 flex h-full flex-1 items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-200 ${
              isAdminOnly ? 'text-white' : 'text-neutral-400'
            }`}
          >
            <Crown className="h-3 w-3" />
            <span>Admins</span>
          </div>
        </button>
      </div>
    </div>
  );
}
