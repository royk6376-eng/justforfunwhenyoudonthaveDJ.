'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, PlusCircle, Users2 } from 'lucide-react';
import type { DiscoverRoom } from '@shared/protocol';
import { DiscordIcon, GithubIcon } from '@/components/icons/SocialIcons';
import { OtpInput } from '@/components/join/OtpInput';
import { SOCIAL_LINKS } from '@/constants';
import { fetchActiveRooms, fetchDiscoverRooms } from '@/lib/discover';
import {
  generateRandomUsername,
  getOrCreateClientIdentity,
  persistUsername,
} from '@/lib/username';

const ROOM_CODE_LENGTH = 6;

export default function HomePage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [username, setUsername] = useState('');
  const [numActiveUsers, setNumActiveUsers] = useState(0);
  const [discoverRooms, setDiscoverRooms] = useState<DiscoverRoom[]>([]);

  const submitTimer = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const codeRef = useRef(code);
  codeRef.current = code;

  // Beatsync-style generated username, persisted per tab in sessionStorage.
  useEffect(() => {
    const identity = getOrCreateClientIdentity();
    setUsername(identity.username);
    return () => {
      mountedRef.current = false;
      if (submitTimer.current !== null) window.clearTimeout(submitTimer.current);
    };
  }, []);

  // Poll the number of listeners currently connected (every 300ms, like Beatsync).
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const count = await fetchActiveRooms();
      if (!cancelled && count !== null) setNumActiveUsers(count);
    };
    void poll();
    const id = window.setInterval(poll, 300);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  // Poll rooms playing right now (every 5s, like Beatsync).
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const rooms = await fetchDiscoverRooms();
      if (!cancelled && rooms !== null) setDiscoverRooms(rooms);
    };
    void poll();
    const id = window.setInterval(poll, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const submit = useCallback(
    (value: string) => {
      if (!mountedRef.current) return;
      if (value.length === 0) {
        setError('Room code is required');
        return;
      }
      if (!/^\d{6}$/.test(value)) {
        setError('Invalid room code. Please enter 6 digits.');
        return;
      }
      setError(null);
      setIsJoining(true);
      router.push(`/room/${value}`);
    },
    [router]
  );

  const handleCodeChange = useCallback(
    (next: string) => {
      if (submitTimer.current !== null) {
        window.clearTimeout(submitTimer.current);
        submitTimer.current = null;
      }
      setCode(next);
      if (error) setError(null);
      if (next.length === ROOM_CODE_LENGTH) {
        // Small delay so the final slot paints before navigating.
        submitTimer.current = window.setTimeout(() => submit(next), 100);
      }
    },
    [error, submit]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitTimer.current !== null) {
      window.clearTimeout(submitTimer.current);
      submitTimer.current = null;
    }
    submit(codeRef.current);
  };

  const handleCreateRoom = () => {
    if (isCreating || isJoining) return;
    setIsCreating(true);
    let code6 = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      code6 = String(100000 + (buf[0] % 900000));
    } else {
      code6 = String(Math.floor(100000 + Math.random() * 900000));
    }
    router.push(`/room/${code6}`);
  };

  const handleRegenerateName = () => {
    if (isJoining || isCreating) return;
    const next = generateRandomUsername(username);
    setUsername(next);
    persistUsername(next);
  };

  const handleJoinRoom = (roomId: string) => {
    router.push(`/room/${roomId}`);
  };

  const activeLabel = useMemo(
    () => `${numActiveUsers} ${numActiveUsers === 1 ? 'person' : 'people'} listening now`,
    [numActiveUsers]
  );

  return (
    <main className="bs-fade-in min-h-dvh w-full overflow-x-clip">
      <div className="mx-auto mt-24 w-full max-w-[28rem] px-2.5 lg:mt-28 lg:px-1">
        <div className="bs-card-in mx-auto flex flex-col items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900 p-6 shadow-xl">
          {numActiveUsers > 0 ? (
            <div className="bs-slide-down mb-3 flex items-center gap-1.5" style={{ animationDelay: '0.1s' }}>
              <div className="relative flex items-center justify-center">
                <div className="size-2 rounded-full bg-green-500" />
                <div className="absolute size-2.5 animate-ping rounded-full bg-green-500/30" />
              </div>
              <span className="ml-0.5 text-xs text-neutral-500">{activeLabel}</span>
            </div>
          ) : null}

          <h2
            className="bs-slide-down mb-1 text-base font-medium tracking-tight text-white"
            style={{ animationDelay: '0.13s' }}
          >
            Join a Beatsync Room
          </h2>

          <p className="bs-fade-in mb-5 text-center text-xs text-neutral-400" style={{ animationDelay: '0.15s' }}>
            Enter a room code to join or create a new room
          </p>

          <form onSubmit={handleFormSubmit} className="w-full">
            <div className="bs-rise-in flex justify-center" style={{ animationDelay: '0.2s' }}>
              <OtpInput
                value={code}
                onChange={handleCodeChange}
                onComplete={(value) => {
                  // onComplete is also handled via handleCodeChange's 6-digit timer.
                  if (submitTimer.current === null) {
                    submitTimer.current = window.setTimeout(() => submit(value), 100);
                  }
                }}
                maxLength={ROOM_CODE_LENGTH}
                autoFocus
                disabled={isJoining}
              />
            </div>
            {error ? (
              <p className="bs-error-in mt-1 text-center text-xs text-red-500" role="alert">
                {error}
              </p>
            ) : null}

            <div
              className="bs-rise-in mt-5 flex items-center justify-center"
              style={{ animationDelay: '0.25s' }}
            >
              <div className="text-sm text-neutral-400">
                You&apos;ll join as{' '}
                <span
                  key={username}
                  className="bs-blur-in inline-block font-medium text-primary"
                >
                  {username || '\u00A0'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRegenerateName}
                disabled={isJoining || isCreating}
                className="-mr-2 ml-2 inline-flex h-6 items-center justify-center gap-2 whitespace-nowrap rounded-md px-2 text-xs text-neutral-500 transition-[color] hover:text-neutral-300 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-neutral-700 disabled:pointer-events-none disabled:opacity-50"
              >
                Regenerate
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={isJoining || isCreating}
                className="bs-create-btn flex w-full cursor-pointer items-center justify-center rounded-full bg-primary px-5 py-2 text-sm font-medium tracking-wide text-primary-foreground hover:shadow-lg hover:shadow-zinc-50/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-neutral-600 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <PlusCircle size={16} className="mr-2" />
                <span>{isCreating ? 'Creating...' : 'Create new room'}</span>
              </button>
            </div>
          </form>

          <p
            className="bs-fade-in mt-5 text-center text-xs leading-relaxed text-neutral-500"
            style={{ animationDelay: '0.4s' }}
          >
            Use native device speakers.
          </p>

          <div
            className="bs-scale-x-in my-4 h-px w-full bg-neutral-800"
            style={{ animationDelay: '0.5s' }}
          />

          <div className="bs-fade-in flex items-center gap-4" style={{ animationDelay: '0.6s' }}>
            <a
              href={SOCIAL_LINKS.discord}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-xs text-neutral-400 transition-colors hover:text-white"
            >
              <DiscordIcon size={17} />
              <span>Join Community</span>
            </a>
            <div className="h-4 w-px bg-neutral-700" />
            <a
              href={SOCIAL_LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-xs text-neutral-400 transition-colors hover:text-white"
            >
              <GithubIcon size={16} />
              <span>GitHub</span>
            </a>
          </div>
        </div>

        {discoverRooms.length > 0 ? (
          <div className="bs-rise-in mb-32 mt-12 w-full max-w-[32rem]" style={{ animationDelay: '0.4s' }}>
            <h3 className="mb-1.5 text-xs font-medium uppercase tracking-[0.1em] text-neutral-500">
              Playing Now
            </h3>
            <div className="space-y-1">
              {discoverRooms.map((room, index) => {
                const title = room.playbackState.audioSource || 'No track playing';
                return (
                  <button
                    key={room.roomId}
                    type="button"
                    onClick={() => handleJoinRoom(room.roomId)}
                    className="bs-row-in group relative -mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer items-center gap-3 rounded-md p-3 text-left transition-colors duration-200 hover:bg-white/[0.05] focus-visible:bg-white/[0.05] focus-visible:outline-none"
                    style={{ animationDelay: `${0.5 + 0.04 * index}s` }}
                  >
                    <div className="relative size-10 flex-shrink-0">
                      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded">
                        <div className="flex h-full w-full items-center justify-center bg-neutral-800">
                          <Users2 className="h-5 w-5 text-neutral-600" />
                        </div>
                      </div>
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium leading-tight text-white">{title}</p>
                        {room.audioSources.length > 1 ? (
                          <span className="flex-shrink-0 text-[11px] font-medium text-neutral-500">
                            {room.audioSources.length} tracks
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center justify-between">
                        <p className="truncate text-xs text-neutral-500">
                          <span className="font-mono">{room.roomId}</span>
                        </p>
                        <div className="flex items-center gap-1 pl-2">
                          <div className="flex -space-x-2.5">
                            {room.clients.slice(0, 5).map((client) => (
                              <span
                                key={client.clientId}
                                className="relative flex size-[18px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-800 ring-1 ring-black/60"
                                title={client.username}
                              >
                                <Users2 className="h-2 w-2 text-neutral-500" />
                              </span>
                            ))}
                          </div>
                          {room.clients.length > 5 ? (
                            <span className="text-[10px] font-medium text-neutral-500">
                              +{room.clients.length - 5}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 flex-shrink-0 text-neutral-600 transition-colors group-hover:text-neutral-400" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
