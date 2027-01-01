'use client';

import { use, useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { Library, ListMusic, PartyPopper } from 'lucide-react';
import { ROOM_CODE_REGEX, sanitizeRoomCode } from '@shared/protocol';
import { useSyncRoom } from '@/hooks/useSyncRoom';
import { BeatFlash } from '@/components/room/BeatFlash';
import { BottomPlayer } from '@/components/room/BottomPlayer';
import { LeftPanel } from '@/components/room/LeftPanel';
import { MainPanel } from '@/components/room/MainPanel';
import { RightPanel } from '@/components/room/RightPanel';
import { SyncProgress } from '@/components/room/SyncProgress';
import { Toasts } from '@/components/room/Toasts';
import { TopBar } from '@/components/room/TopBar';

type MobileTab = 'library' | 'queue' | 'spatial';

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = use(params);
  const roomCode = useMemo(() => sanitizeRoomCode(rawCode || ''), [rawCode]);
  const isValidCode = ROOM_CODE_REGEX.test(roomCode);

  if (!isValidCode) {
    return (
      <main className="bs-fade-in flex min-h-dvh w-full items-center justify-center bg-background px-2.5">
        <div className="bs-card-in flex w-full max-w-[28rem] flex-col items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900 p-6 shadow-xl">
          <h2 className="mb-1 text-base font-medium tracking-tight text-white">Invalid room code</h2>
          <p className="mb-5 text-center text-xs text-neutral-400">
            Room codes must be 4–10 letters or numbers.
          </p>
          <Link
            href="/"
            className="bs-create-btn flex w-full cursor-pointer items-center justify-center rounded-full bg-primary px-5 py-2 text-sm font-medium tracking-wide text-primary-foreground hover:shadow-lg hover:shadow-zinc-50/50"
          >
            Go to home
          </Link>
        </div>
      </main>
    );
  }

  return <RoomExperience roomCode={roomCode} />;
}

function RoomExperience({ roomCode }: { roomCode: string }) {
  const room = useSyncRoom(roomCode);
  const [systemStarted, setSystemStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('queue');

  const handleStartSystem = useCallback(async () => {
    setStarting(true);
    try {
      await room.unlockAudio();
    } catch {
      // Web Audio may already be running or unavailable; the engine reports its own status.
    } finally {
      setStarting(false);
      setSystemStarted(true);
    }
  }, [room]);

  const toggleMetronome = useCallback(() => setMetronomeOn((v) => !v), []);
  const showChrome =
    systemStarted && room.connectionState !== 'reconnecting' && room.connectionState !== 'error';
  const beatOffsetMs = room.syncStats.offsetMs + room.calibrationMs;

  return (
    <div className="flex h-dvh w-full flex-col bg-neutral-950 text-white">
      <BeatFlash active={metronomeOn && showChrome} offsetMs={beatOffsetMs} />

      {showChrome ? <TopBar room={room} roomCode={roomCode} /> : null}

      <SyncProgress
        room={room}
        systemStarted={systemStarted}
        starting={starting}
        onStartSystem={handleStartSystem}
      />

      {systemStarted ? (
        <div className="bs-fade-in flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Desktop layout (lg+) */}
          <div className="hidden min-h-0 flex-1 overflow-hidden lg:flex">
            <LeftPanel
              room={room}
              roomCode={roomCode}
              metronomeOn={metronomeOn}
              onToggleMetronome={toggleMetronome}
              className="flex"
            />
            <MainPanel room={room} />
            <RightPanel room={room} />
          </div>

          {/* Mobile layout (< lg) */}
          <div className="flex min-h-0 flex-1 flex-col lg:hidden">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div
                role="tablist"
                aria-label="Room sections"
                className="grid h-12 w-full shrink-0 grid-cols-3 rounded-none bg-gradient-to-r from-neutral-950 via-neutral-900 to-neutral-950 p-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'library'}
                  onClick={() => setMobileTab('library')}
                  className={`flex h-full flex-1 items-center justify-center gap-1 rounded-none text-xs transition-all duration-200 ${
                    mobileTab === 'library'
                      ? 'bg-white/5 text-white'
                      : 'text-neutral-400'
                  }`}
                >
                  <Library size={16} /> Session
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'queue'}
                  onClick={() => setMobileTab('queue')}
                  className={`flex h-full flex-1 items-center justify-center gap-1 rounded-none text-xs transition-all duration-200 ${
                    mobileTab === 'queue'
                      ? 'bg-white/5 text-white'
                      : 'text-neutral-400'
                  }`}
                >
                  <ListMusic size={16} /> Music
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'spatial'}
                  onClick={() => setMobileTab('spatial')}
                  className={`flex h-full flex-1 items-center justify-center gap-1 rounded-none text-xs transition-all duration-200 ${
                    mobileTab === 'spatial'
                      ? 'bg-white/5 text-white'
                      : 'text-neutral-400'
                  }`}
                >
                  <PartyPopper className="h-4 w-4" /> Fun
                </button>
              </div>

              <div className="mt-0 min-h-0 flex-1 overflow-hidden">
                {mobileTab === 'library' ? (
                  <LeftPanel
                    room={room}
                    roomCode={roomCode}
                    metronomeOn={metronomeOn}
                    onToggleMetronome={toggleMetronome}
                    className="flex h-full w-full"
                  />
                ) : mobileTab === 'queue' ? (
                  <MainPanel room={room} />
                ) : (
                  <RightPanel room={room} />
                )}
              </div>
            </div>
          </div>

          <BottomPlayer
            room={room}
            metronomeOn={metronomeOn}
            onToggleMetronome={toggleMetronome}
          />
        </div>
      ) : null}

      <Toasts toasts={room.toasts} />
    </div>
  );
}
