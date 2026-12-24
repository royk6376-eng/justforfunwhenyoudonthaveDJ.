'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, AudioWaveform, Clock, Radio, Users, Sparkles } from 'lucide-react';
import { ROOM_CODE_REGEX, sanitizeRoomCode } from '@shared/protocol';
import { SyncBeatLogo } from '@/components/SyncBeatLogo';
import { generateRoomCode } from '@/lib/username';

export default function HomePage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleCreateRoom = () => {
    const code = generateRoomCode();
    router.push(`/room/${code}`);
  };

  const handleJoinRoom = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeRoomCode(joinCode);
    if (!ROOM_CODE_REGEX.test(cleaned)) {
      setError('Enter a valid room code (4–10 letters or numbers).');
      return;
    }
    setError(null);
    router.push(`/room/${cleaned}`);
  };

  return (
    <main className="min-h-screen flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
      {/* Top Navbar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <SyncBeatLogo size={38} showWordmark isPlaying />
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>No login required</span>
        </div>
      </header>

      {/* Hero + Action Card */}
      <section className="w-full max-w-4xl mx-auto my-auto py-12 sm:py-16 flex flex-col items-center text-center gap-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3.5 py-1 text-xs font-medium text-cyan-200">
          <Sparkles className="h-3.5 w-3.5" />
          <span>NTP-Style Clock Sync · Web Audio API</span>
        </div>

        <div className="space-y-4 max-w-2xl">
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.08]">
            Turn every device into{' '}
            <span className="bg-gradient-to-r from-cyan-400 via-indigo-400 to-violet-400 bg-clip-text text-transparent">
              one synced speaker
            </span>
          </h1>
          <p className="text-base sm:text-lg text-slate-400 leading-relaxed max-w-xl mx-auto">
            Create a room, share a 6-character code, and play audio across phones, tablets, and
            computers simultaneously with millisecond-accurate timing.
          </p>
        </div>

        {/* Create / Join Card */}
        <div className="w-full max-w-md glass-panel rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
          <button
            type="button"
            onClick={handleCreateRoom}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 via-indigo-500 to-violet-500 px-5 py-3 text-sm sm:text-base font-semibold text-white shadow-xl shadow-cyan-500/25 hover:brightness-110 active:scale-[0.99] transition"
          >
            <Radio className="h-4 w-4" />
            <span>Create New Room</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] uppercase tracking-widest text-slate-500 font-medium">
              or join with code
            </span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleJoinRoom} className="flex flex-col gap-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(sanitizeRoomCode(e.target.value));
                  if (error) setError(null);
                }}
                placeholder="e.g. K9X4M2"
                maxLength={10}
                autoComplete="off"
                autoCapitalize="characters"
                aria-label="Room code"
                className="flex-1 min-h-[46px] rounded-xl bg-obsidian-950/80 border border-white/10 px-4 text-center font-mono text-base tracking-[0.18em] text-white placeholder:text-slate-600 placeholder:tracking-normal focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-500/20 transition"
              />
              <button
                type="submit"
                className="min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-5 text-sm font-semibold text-white hover:bg-white/[0.12] active:scale-[0.98] transition"
              >
                Join
              </button>
            </div>
            {error && <p className="text-xs text-rose-400 text-left px-1">{error}</p>}
          </form>
        </div>

        {/* Feature Highlights */}
        <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <div className="glass-card rounded-2xl p-4 text-left flex flex-col gap-1.5">
            <div className="h-9 w-9 rounded-xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center mb-1">
              <Clock className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-white">NTP-Style Clock Sync</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Lowest-RTT ping bursts continuously measure clock offset and smooth network jitter.
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 text-left flex flex-col gap-1.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center mb-1">
              <AudioWaveform className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-white">Web Audio Precision</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Future-scheduled playback with automatic drift correction and Bluetooth offset tuning.
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 text-left flex flex-col gap-1.5">
            <div className="h-9 w-9 rounded-xl bg-violet-500/15 text-violet-300 flex items-center justify-center mb-1">
              <Users className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-white">Instant Shared Rooms</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Upload audio, try built-in demo beats, and see every connected device live.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full max-w-5xl mx-auto pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span>SyncBeat · Open-source MIT License</span>
        <span>
          Inspired conceptually by{' '}
          <a
            href="https://beatsync.gg/"
            target="_blank"
            rel="noreferrer"
            className="text-slate-400 hover:text-cyan-300 underline underline-offset-2 transition"
          >
            beatsync.gg
          </a>
          {' '}· Built from scratch
        </span>
      </footer>
    </main>
  );
}
