'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Repeat, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import { Slider } from '@/components/ui/Slider';
import { formatTimePadded } from '@/lib/username';
import { GlobalVolumeControl } from './GlobalVolumeControl';
import { NudgeControl } from './NudgeControl';
import type { RoomApi } from './types';

function Player({ room }: { room: RoomApi }) {
  const canMutate = room.canControl;
  const isPlaying = room.playback.status === 'playing';
  const track = room.activeTrack;
  const duration = track && track.durationSec > 0 ? track.durationSec : 0;
  const trackCount = room.tracks.length;

  const [sliderPosition, setSliderPosition] = useState(0);
  const isDraggingRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);
  const { getDisplayPositionSec, seek, pause, play } = room;
  const playbackSequence = room.playback.sequence;

  // Sync the slider when paused or when playback state changes.
  useEffect(() => {
    if (!isPlaying && !isDraggingRef.current) {
      setSliderPosition(getDisplayPositionSec());
    }
  }, [isPlaying, playbackSequence, getDisplayPositionSec]);

  // Smooth position updates while playing (React state throttled to ~4/sec).
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const loop = () => {
      if (!isDraggingRef.current) {
        const now = performance.now();
        if (now - last > 250) {
          setSliderPosition(getDisplayPositionSec());
          last = now;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, getDisplayPositionSec]);

  const handleSliderChange = useCallback(
    (value: number) => {
      if (!canMutate) return;
      isDraggingRef.current = true;
      setSliderPosition(value);
      pendingSeekRef.current = value;
    },
    [canMutate]
  );

  const commitSeek = useCallback(() => {
    const position = pendingSeekRef.current;
    if (position === null) return;
    pendingSeekRef.current = null;
    isDraggingRef.current = false;
    setSliderPosition(position);
    if (!canMutate) return;
    seek(position);
  }, [canMutate, seek]);

  const handlePlay = useCallback(() => {
    if (!canMutate) return;
    if (isPlaying) {
      pause();
    } else {
      void play();
    }
  }, [canMutate, isPlaying, pause, play]);

  // Space toggles play/pause unless typing in a field.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          (e.target as HTMLElement | null)?.isContentEditable
        )
      ) {
        e.preventDefault();
        if (canMutate) handlePlay();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canMutate, handlePlay]);

  return (
    <div className="flex w-full justify-center">
      <div className="w-full max-w-[37rem]">
        <div className="mb-2 flex items-center justify-center gap-6">
          <button
            type="button"
            aria-label="Toggle shuffle"
            onClick={() => {
              if (canMutate) room.toggleShuffle();
            }}
            disabled={trackCount <= 1 || !canMutate}
            className={`cursor-pointer text-gray-400 transition-colors duration-200 hover:scale-105 hover:text-white disabled:cursor-not-allowed ${
              room.shuffled ? 'text-primary-400' : ''
            } ${!canMutate ? 'cursor-not-allowed opacity-50' : ''}`}
          >
            <div className="relative">
              <Shuffle className={`relative size-4 ${room.shuffled ? 'text-primary-400' : 'text-current'}`} />
              {room.shuffled ? (
                <div className="absolute left-1/2 top-[1.125rem] h-1 w-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-green-500" />
              ) : null}
            </div>
          </button>

          <button
            type="button"
            aria-label="Previous track"
            onClick={() => {
              if (canMutate && !room.shuffled) room.prevTrack();
            }}
            disabled={room.shuffled || trackCount <= 1 || !canMutate}
            className={`cursor-pointer text-gray-400 transition-colors duration-200 hover:scale-105 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${
              !canMutate ? 'cursor-not-allowed opacity-50' : ''
            }`}
          >
            <SkipBack className="h-7 w-7 fill-current md:h-5 md:w-5" />
          </button>

          <button
            type="button"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={handlePlay}
            disabled={!canMutate}
            className={`cursor-pointer rounded-full bg-white p-3 text-black transition-transform duration-200 hover:scale-105 focus:outline-none md:p-2 ${
              !canMutate ? 'cursor-not-allowed opacity-50' : ''
            }`}
          >
            {isPlaying ? (
              <Pause className="h-5 w-5 fill-current stroke-1 md:h-4 md:w-4" />
            ) : (
              <Play className="h-5 w-5 fill-current md:h-4 md:w-4" />
            )}
          </button>

          <button
            type="button"
            aria-label="Next track"
            onClick={() => {
              if (canMutate) room.nextTrack();
            }}
            disabled={trackCount <= 1 || !canMutate}
            className={`cursor-pointer text-gray-400 transition-colors duration-200 hover:scale-105 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${
              !canMutate ? 'cursor-not-allowed opacity-50' : ''
            }`}
          >
            <SkipForward className="h-7 w-7 fill-current md:h-5 md:w-5" />
          </button>

          <button
            type="button"
            aria-label="Repeat is always on"
            tabIndex={-1}
            className="cursor-default text-gray-400 transition-colors duration-200 hover:scale-105 hover:text-white"
          >
            <div className="relative">
              <Repeat className="relative size-4 text-primary-400" />
              <div className="absolute left-1/2 top-[1.125rem] h-1 w-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-green-500" />
            </div>
          </button>
        </div>

        <div className="flex items-center gap-0">
          <span className="min-w-11 select-none text-xs text-neutral-400">
            {formatTimePadded(sliderPosition)}
          </span>
          <Slider
            value={Math.min(sliderPosition, duration || 1)}
            min={0}
            max={duration || 1}
            step={0.01}
            ariaLabel="Seek"
            disabled={!canMutate || duration <= 0}
            className={!canMutate ? 'opacity-50' : ''}
            onValueChange={handleSliderChange}
            onValueCommit={commitSeek}
          />
          <span className="min-w-11 select-none text-right text-xs text-neutral-400">
            {duration > 0 ? formatTimePadded(duration) : ''}
          </span>
        </div>
      </div>
    </div>
  );
}

export function BottomPlayer({
  room,
  metronomeOn,
  onToggleMetronome,
}: {
  room: RoomApi;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
}) {
  return (
    <div className="relative z-10 flex-shrink-0 border-t border-neutral-800/50 bg-neutral-900/10 p-4 pb-safe-plus-4 shadow-[0_-5px_15px_rgba(0,0,0,0.1)] backdrop-blur-lg">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        <div className="absolute left-6 hidden lg:block">
          <NudgeControl room={room} metronomeOn={metronomeOn} onToggleMetronome={onToggleMetronome} />
        </div>
        <div className="mx-auto max-w-3xl flex-1">
          <Player room={room} />
        </div>
        <div className="absolute right-6 hidden lg:block">
          <GlobalVolumeControl room={room} />
        </div>
      </div>
    </div>
  );
}
