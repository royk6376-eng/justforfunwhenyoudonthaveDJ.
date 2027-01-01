'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, MinusIcon, Pause, Play } from 'lucide-react';
import type { Track } from '@shared/protocol';
import { formatTimePadded } from '@/lib/username';
import type { RoomApi } from './types';

function LoadDefaultTracksButton({ room }: { room: RoomApi }) {
  const [isLoading, setIsLoading] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (isLoading && room.tracks.length > 0) {
      setIsLoading(false);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    }
  }, [room.tracks.length, isLoading]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (isLoading) return;
    setIsLoading(true);
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => setIsLoading(false), 6000);
    // SyncBeat ships two built-in demo tracks: load both so skip/next works.
    await room.addDemoTrack('pulse');
    await room.addDemoTrack('aurora');
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isLoading}
      className="bs-create-btn relative inline-flex cursor-pointer items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-medium tracking-wide text-primary-foreground transition-shadow duration-500 hover:shadow-lg hover:shadow-zinc-50/50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-4 w-4">
            <svg className="h-full w-full animate-spin" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="35"
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 35 * 0.25}
                className="text-primary-foreground"
              />
            </svg>
          </div>
        </div>
      )}
      <span className={isLoading ? 'opacity-0' : 'opacity-100'}>Load default tracks</span>
    </button>
  );
}

function QueueItem({
  room,
  track,
  index,
  canMutate,
}: {
  room: RoomApi;
  track: Track;
  index: number;
  canMutate: boolean;
}) {
  const isSelected = room.playback.trackId === track.id;
  const isPlayingThis = isSelected && room.playback.status === 'playing';
  const isLoading = isSelected && room.audioStatus === 'loading';
  const isError = isSelected && room.audioStatus === 'error';
  const duration = track.durationSec > 0 ? formatTimePadded(track.durationSec) : null;

  const handleClick = () => {
    if (!canMutate || isLoading || isError) return;
    if (isSelected) {
      if (isPlayingThis) room.pause();
      else void room.play();
    } else {
      void room.selectTrack(track.id, true);
    }
  };

  return (
    <div
      className={`group flex select-none items-center rounded-md py-3 pl-2 pr-4 transition-colors ${
        isSelected ? 'text-white hover:bg-neutral-700/20' : 'text-neutral-300 hover:bg-neutral-700/20'
      } ${!canMutate ? 'text-white/50' : ''} ${isLoading || isError ? 'cursor-not-allowed opacity-60' : canMutate ? 'cursor-pointer' : ''}`}
      onClick={handleClick}
      role="button"
      tabIndex={canMutate ? 0 : -1}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      {/* Track number / play indicator */}
      <div className="relative flex h-6 w-6 flex-shrink-0 cursor-default select-none items-center justify-center">
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-4 animate-spin text-neutral-400" />
          </div>
        ) : isError ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <AlertCircle className="size-4 text-red-400" />
          </div>
        ) : (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-label={isPlayingThis ? 'Pause track' : 'Play track'}
              className="absolute inset-0 flex h-full w-full select-none items-center justify-center text-sm text-white opacity-0 transition-transform hover:scale-110 group-hover:opacity-100"
            >
              {isPlayingThis ? (
                <Pause className="size-3.5 fill-current stroke-1" />
              ) : (
                <Play className="size-3.5 fill-current" />
              )}
            </button>
            <div className="flex h-full w-full select-none items-center justify-center group-hover:opacity-0">
              {isPlayingThis ? (
                <div className="flex h-4 w-4 items-end justify-center gap-[2px]">
                  <div className="h-[40%] w-[2px] animate-sound-wave-1 bg-primary-500" />
                  <div className="h-[80%] w-[2px] animate-sound-wave-2 bg-primary-500" />
                  <div className="h-[60%] w-[2px] animate-sound-wave-3 bg-primary-500" />
                </div>
              ) : (
                <span
                  className={`select-none text-sm group-hover:opacity-0 ${
                    isSelected ? 'text-primary-400' : 'text-neutral-400'
                  }`}
                >
                  {index + 1}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Track name */}
      <div className="ml-3 min-w-0 flex-grow select-none">
        <div
          className={`truncate text-sm font-medium select-none ${
            isSelected && !isLoading ? 'text-primary-400' : ''
          } ${isError ? 'text-red-400' : ''} ${isLoading ? 'opacity-60' : ''}`}
          title={track.artist ? `${track.title} — ${track.artist}` : track.title}
        >
          {track.title}
        </div>
      </div>

      {/* Duration & delete */}
      <div className="ml-4 flex items-center gap-2">
        <div className="min-w-[3rem] select-none text-right text-xs text-neutral-500">
          {duration ? <span>{duration}</span> : <span className="text-neutral-700">--:--</span>}
        </div>
        {canMutate && (
          <button
            type="button"
            aria-label={`Remove ${track.title}`}
            className="rounded-full p-1 text-neutral-500 transition-colors duration-150 hover:scale-110 hover:text-red-400 focus:text-red-400 focus:outline-none"
            onClick={(e) => {
              e.stopPropagation();
              room.removeTrack(track.id);
            }}
          >
            <MinusIcon className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function QueueList({ room, filterQuery }: { room: RoomApi; filterQuery: string }) {
  const canMutate = room.canControl;
  const query = filterQuery.trim().toLowerCase();
  const filtered = query
    ? room.tracks.filter(
        (t) =>
          t.title.toLowerCase().includes(query) ||
          (t.artist ?? '').toLowerCase().includes(query) ||
          (t.isDemo ? 'demo' : '').includes(query)
      )
    : room.tracks;

  return (
    <div>
      <div className="space-y-1">
        {room.tracks.length > 0 ? (
          filtered.length > 0 ? (
            filtered.map((track, index) => {
              const originalIndex = room.tracks.findIndex((t) => t.id === track.id);
              return (
                <QueueItem
                  key={track.id}
                  room={room}
                  track={track}
                  index={originalIndex >= 0 ? originalIndex : index}
                  canMutate={canMutate}
                />
              );
            })
          ) : (
            <div className="w-full py-8 text-center text-sm text-neutral-400 select-none">
              No tracks match “{filterQuery.trim()}”
            </div>
          )
        ) : (
          <div className="bs-fade-in flex w-full select-none flex-col items-center justify-center gap-3 text-center text-neutral-300">
            {canMutate ? (
              <>
                <div className="text-sm text-neutral-400">No tracks yet</div>
                <LoadDefaultTracksButton room={room} />
              </>
            ) : (
              <span className="text-sm">No tracks available</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
