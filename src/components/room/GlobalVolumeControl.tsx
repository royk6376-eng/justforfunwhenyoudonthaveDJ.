'use client';

import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { Slider } from '@/components/ui/Slider';
import type { RoomApi } from './types';

export function GlobalVolumeControl({ room, isMobile = false }: { room: RoomApi; isMobile?: boolean }) {
  const effective = room.muted ? 0 : room.volume;
  const percent = Math.round(effective * 100);

  const icon =
    percent === 0 ? (
      <VolumeX className="h-4 w-4" />
    ) : percent < 50 ? (
      <Volume1 className="h-4 w-4" />
    ) : (
      <Volume2 className="h-4 w-4" />
    );

  const handleToggleMute = () => {
    if (effective > 0) {
      room.toggleMute();
    } else {
      room.setVolume(0.5);
    }
  };

  const handleChange = (value: number) => {
    room.setVolume(Math.max(0, Math.min(1, value / 100)));
  };

  if (isMobile) {
    return (
      <div>
        <div className="flex items-center justify-between px-4 pt-3">
          <h2 className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-neutral-500">
            <Volume2 className="h-3.5 w-3.5" />
            <span>Global Volume</span>
          </h2>
        </div>
        <div className="px-4 pb-3">
          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={percent === 0 ? 'Unmute device' : 'Mute device'}
              className="text-neutral-400 transition-colors hover:text-white"
            >
              {icon}
            </button>
            <Slider
              value={percent}
              min={0}
              max={100}
              step={1}
              onValueChange={handleChange}
              ariaLabel="Device volume"
              className="flex-1"
            />
            <div className="min-w-[3rem] text-right text-xs text-neutral-400">{percent}%</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bs-fade-in flex items-center gap-2">
      <button
        type="button"
        onClick={handleToggleMute}
        aria-label={percent === 0 ? 'Unmute device' : 'Mute device'}
        className="text-neutral-400 transition-colors hover:text-white"
      >
        {icon}
      </button>
      <div className="flex w-24 items-center">
        <Slider value={percent} min={0} max={100} step={1} onValueChange={handleChange} ariaLabel="Device volume" className="w-full" />
      </div>
    </div>
  );
}
