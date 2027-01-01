'use client';

import Link from 'next/link';
import { Crown, Hash, Users } from 'lucide-react';
import { DiscordIcon, GithubIcon } from '@/components/icons/SocialIcons';
import { SOCIAL_LINKS } from '@/constants';
import type { RoomApi } from './types';
import { SYNC_TARGET_MEASUREMENTS } from './types';

export function TopBar({ room, roomCode }: { room: RoomApi; roomCode: string }) {
  const measurements = Math.min(room.syncStats.sampleCount, SYNC_TARGET_MEASUREMENTS);
  const progress = (measurements / SYNC_TARGET_MEASUREMENTS) * 31.4;
  const userCount = room.devices.length;
  const offset = room.syncStats.offsetMs;
  const rtt = room.syncStats.rttMs ?? 0;
  const outputLatency = room.getOutputLatencyMs();

  return (
    <div className="z-50 flex h-8 items-center justify-between border-b border-zinc-800 bg-black/80 px-4 backdrop-blur-md">
      <div className="flex items-center space-x-4 py-2 text-xs text-neutral-400 md:py-0">
        {room.isHost && (
          <div className="flex items-center" title="You are the host">
            <Crown className="h-3 w-3 text-green-500" fill="currentColor" />
          </div>
        )}
        <Link href="/" className="font-medium transition-colors hover:text-white">
          Beatsync
        </Link>

        <div className="hidden items-center md:flex">
          <svg width="14" height="14" viewBox="0 0 14 14" className="mr-1">
            <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-neutral-600" />
            <circle
              cx="7"
              cy="7"
              r="5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-green-500"
              strokeDasharray={`${progress} 31.4`}
              strokeLinecap="round"
              transform="rotate(-90 7 7)"
              style={{ transition: 'stroke-dasharray 0.3s ease-in-out' }}
            />
          </svg>
          <span className="text-xs">
            {measurements}/{SYNC_TARGET_MEASUREMENTS}
          </span>
        </div>

        <div className="flex items-center">
          <Hash size={12} className="mr-1" />
          <span className="flex items-center">{roomCode}</span>
        </div>

        <div className="flex items-center">
          <Users size={12} className="mr-1" />
          <span className="flex items-center">
            <span className="mr-1.5">
              {userCount} {userCount === 1 ? 'user' : 'users'}
            </span>
          </span>
        </div>

        <div className="hidden md:block">|</div>

        <div className="hidden items-center space-x-2 md:flex">
          <span>Offset: {offset.toFixed(2)}ms</span>
          <span>RTT: {rtt.toFixed(2)}ms</span>
          <span>OL: {outputLatency.toFixed(0)}ms</span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2.5">
        <a
          href={SOCIAL_LINKS.discord}
          target="_blank"
          rel="noopener noreferrer"
          className="text-neutral-400 transition-colors hover:text-white"
          aria-label="Join the community on Discord"
        >
          <DiscordIcon size={17} />
        </a>
        <a
          href={SOCIAL_LINKS.github}
          target="_blank"
          rel="noopener noreferrer"
          className="text-neutral-400 transition-colors hover:text-white"
          aria-label="View source on GitHub"
        >
          <GithubIcon size={16} />
        </a>
      </div>
    </div>
  );
}
