'use client';

import { Hash } from 'lucide-react';
import { AudioUploaderMinimal } from './AudioUploader';
import { ConnectedUsersList } from './ConnectedUsersList';
import { RoomQRCode } from './CopyRoomModal';
import { GlobalVolumeControl } from './GlobalVolumeControl';
import { MobileNudgeControl } from './NudgeControl';
import { PlaybackPermissions } from './PlaybackPermissions';
import type { RoomApi } from './types';
import { SYNC_TARGET_MEASUREMENTS } from './types';

function Separator() {
  return <div className="h-px w-full shrink-0 bg-neutral-800/50" />;
}

export function LeftPanel({
  room,
  roomCode,
  metronomeOn,
  onToggleMetronome,
  className = '',
}: {
  room: RoomApi;
  roomCode: string;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
  className?: string;
}) {
  const offset = room.syncStats.offsetMs;
  const rtt = room.syncStats.rttMs ?? 0;
  const outputLatency = room.getOutputLatencyMs();
  const measurements = Math.min(room.syncStats.sampleCount, SYNC_TARGET_MEASUREMENTS);

  return (
    <div
      className={`flex w-full flex-shrink-0 flex-col space-y-1 overflow-y-auto border-l border-neutral-800/50 bg-neutral-900/50 pb-4 text-sm backdrop-blur-md lg:w-80 lg:pb-0 ${className}`}
    >
      <div className="mt-1 space-y-2.5 px-3.5 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium">
            <Hash size={18} />
            <span>Room {roomCode}</span>
          </div>
          <RoomQRCode roomCode={roomCode} />
        </div>
      </div>

      <Separator />

      <div className="flex items-center gap-3 px-3.5 py-2 font-mono text-[10px] text-neutral-500 lg:hidden">
        <span>Offset: {offset.toFixed(1)}ms</span>
        <span>RTT: {rtt.toFixed(1)}ms</span>
        <span>OL: {outputLatency.toFixed(0)}ms</span>
        <span>
          NTP: {measurements}/{SYNC_TARGET_MEASUREMENTS}
        </span>
      </div>

      <Separator />

      <PlaybackPermissions room={room} />

      <Separator />

      <div className="block lg:hidden">
        <GlobalVolumeControl room={room} isMobile />
        <Separator />
        <MobileNudgeControl room={room} metronomeOn={metronomeOn} onToggleMetronome={onToggleMetronome} />
        <Separator />
      </div>

      <ConnectedUsersList room={room} />

      <div className="bs-mt-auto pb-4 pt-2 text-neutral-400">
        <div className="flex flex-col gap-2 border-t border-neutral-800/50 p-4">
          <h5 className="text-xs font-medium text-neutral-300">Tips</h5>
          <ul className="list-outside list-disc space-y-1.5 pl-4">
            <li className="text-xs leading-relaxed">{"Play on speaker directly. Don't use Bluetooth."}</li>
          </ul>
        </div>
        <div className="pl-1">
          <AudioUploaderMinimal room={room} />
        </div>
      </div>
    </div>
  );
}
