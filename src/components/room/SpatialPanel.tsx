'use client';

import { AudioLines, Info, RefreshCw, Sparkles } from 'lucide-react';
import { Visualizer } from '@/components/Visualizer';
import type { RoomApi } from './types';

export function SpatialPanel({ room }: { room: RoomApi }) {
  const track = room.activeTrack;
  const isPlaying = room.playback.status === 'playing';

  return (
    <div className="h-full w-full px-4">
      <div className="flex flex-1 flex-col">
        {/* Live output visualizer */}
        <div className="space-y-2 py-3 mt-1">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Sparkles size={16} />
            <span>Audio Effects</span>
          </div>

          <div className="space-y-2">
            <div className="rounded-md bg-neutral-800/20 p-3 transition-colors hover:bg-neutral-800/30">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-neutral-300">
                  <AudioLines className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                  <span className="truncate">{track ? track.title : 'No track selected'}</span>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-neutral-500">
                  {isPlaying ? 'playing' : room.playback.status}
                </span>
              </div>
              <Visualizer getAnalyser={room.getAnalyser} isPlaying={isPlaying} trackTitle={track?.title ?? null} />
            </div>

            <div className="rounded-md bg-neutral-800/20 p-3 transition-colors hover:bg-neutral-800/30">
              <div className="text-xs font-medium text-neutral-300">Clock</div>
              <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                Offset {room.syncStats.offsetMs.toFixed(1)}ms · RTT{' '}
                {room.syncStats.rttMs === null ? '—' : `${room.syncStats.rttMs.toFixed(1)}ms`} · Drift{' '}
                {room.driftMs.toFixed(1)}ms
              </p>
              <button
                type="button"
                onClick={room.forceResyncClock}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-neutral-800 px-3 py-1 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-700 hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
                Re-sync clock
              </button>
            </div>

            <div className="rounded-md bg-neutral-800/20 p-3 transition-colors hover:bg-neutral-800/30">
              <div className="text-xs font-medium text-neutral-300">Your name</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="truncate text-xs text-neutral-400">{room.username}</span>
                <button
                  type="button"
                  onClick={room.rerollUsername}
                  className="shrink-0 rounded-full bg-neutral-800 px-3 py-1 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-700 hover:text-white"
                >
                  Reroll
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-3 mt-1 flex flex-col gap-3 rounded-lg bg-neutral-800/30 px-4 py-3 text-neutral-400">
          <div className="flex items-start gap-2">
            <div>
              <h5 className="mb-1 flex items-center gap-1.5 text-xs font-medium text-neutral-300">
                <Info className="h-3.5 w-3.5 shrink-0 text-neutral-300" />
                What is this?
              </h5>
              <p className="text-xs leading-relaxed">
                This panel shows the live audio output on this device. Use the visualizer to confirm playback, re-sync
                the room clock if timing drifts, or change how you appear to other listeners. Playback stays in sync
                automatically.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
