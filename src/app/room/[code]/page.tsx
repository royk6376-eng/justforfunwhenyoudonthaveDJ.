'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Dices,
  Link2,
  ListMusic,
  Radio,
  Users,
  Volume2,
  Clock,
  Activity,
} from 'lucide-react';
import { ROOM_CODE_REGEX, sanitizeRoomCode } from '@shared/protocol';
import { useSyncRoom } from '@/hooks/useSyncRoom';
import { SyncBeatLogo } from '@/components/SyncBeatLogo';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { Visualizer } from '@/components/Visualizer';
import { DeviceList } from '@/components/DeviceList';
import { PlaylistPanel } from '@/components/PlaylistPanel';
import { PlayerBar } from '@/components/PlayerBar';

type MobileTab = 'player' | 'playlist' | 'devices';

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = use(params);
  const roomCode = useMemo(() => sanitizeRoomCode(rawCode || ''), [rawCode]);
  const isValidCode = ROOM_CODE_REGEX.test(roomCode);

  if (!isValidCode) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4">
        <SyncBeatLogo size={48} showWordmark />
        <div className="glass-panel rounded-2xl p-6 max-w-sm flex flex-col gap-3">
          <h1 className="text-lg font-semibold text-white">Invalid Room Code</h1>
          <p className="text-sm text-slate-400">
            Room codes must be 4–10 letters or numbers.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Back to Home
          </Link>
        </div>
      </main>
    );
  }

  return <RoomExperience roomCode={roomCode} />;
}

function RoomExperience({ roomCode }: { roomCode: string }) {
  const room = useSyncRoom(roomCode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('player');

  const isPlaying = room.playback.status === 'playing';
  const connected = room.connectionState === 'connected';

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    if (kind === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/room/${roomCode}` : `/room/${roomCode}`;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-obsidian-900/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="shrink-0 hover:opacity-90 transition">
              <SyncBeatLogo size={34} showWordmark isPlaying={isPlaying} />
            </Link>

            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-obsidian-950/70 px-2.5 py-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 hidden sm:inline">
                Room
              </span>
              <span className="font-mono text-xs sm:text-sm font-semibold tracking-wider text-cyan-300">
                {roomCode}
              </span>
              <button
                type="button"
                onClick={() => copyText(roomCode, 'code')}
                title="Copy room code"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'link')}
                title="Copy invite link"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Random Username Badge + Reroll Button */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-obsidian-950/70 pl-3 pr-1.5 py-1">
              <span className="text-xs font-medium text-slate-200 max-w-[110px] sm:max-w-[150px] truncate">
                {room.username}
              </span>
              <button
                type="button"
                onClick={room.rerollUsername}
                title="Generate a new random username"
                aria-label="New random username"
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] hover:bg-cyan-500/20 hover:text-cyan-200 px-2 py-1 text-[11px] font-medium text-slate-300 transition active:scale-95"
              >
                <Dices className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New</span>
              </button>
            </div>

            <SyncStatusBadge
              connectionState={room.connectionState}
              syncStats={room.syncStats}
              driftMs={room.driftMs}
              reconnectAttempt={room.reconnectAttempt}
              maxReconnectAttempts={room.maxReconnectAttempts}
              onResync={room.forceResyncClock}
              onRetry={room.retryConnection}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-36 lg:pb-8 flex flex-col gap-4">
        {/* Autoplay / Audio Enable Banner */}
        {room.audioStatus === 'suspended' && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                <Volume2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-semibold text-amber-100">
                  Enable audio on this device
                </p>
                <p className="text-[11px] text-amber-200/75">
                  Browsers require one tap before Web Audio can play synchronized sound.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void room.unlockAudio()}
              className="min-h-[38px] rounded-xl bg-amber-400 text-obsidian-950 font-semibold text-xs px-4 py-2 hover:bg-amber-300 transition active:scale-95"
            >
              Tap to Sync Audio
            </button>
          </div>
        )}

        {room.connectionState === 'reconnecting' && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-amber-100">
              Reconnecting to the sync server… retry{' '}
              <span className="font-mono">
                {room.reconnectAttempt}/{room.maxReconnectAttempts}
              </span>
              . Playback controls unlock automatically once the room reconnects.
            </p>
            <button
              type="button"
              onClick={room.retryConnection}
              className="min-h-[34px] rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-400/25 transition active:scale-95"
            >
              Retry now
            </button>
          </div>
        )}

        {room.connectionState === 'error' && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-rose-100">
                Sync server unreachable — you are offline
              </p>
              <p className="text-[11px] text-rose-200/80 mt-0.5">
                {room.errorMsg || 'Automatic retries stopped. Check your connection, then tap Retry.'}
              </p>
            </div>
            <button
              type="button"
              onClick={room.retryConnection}
              className="min-h-[36px] rounded-xl bg-rose-400 px-4 py-1.5 text-xs font-semibold text-obsidian-950 hover:bg-rose-300 transition active:scale-95"
            >
              Retry
            </button>
          </div>
        )}

        {room.errorMsg && room.connectionState !== 'error' && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {room.errorMsg}
          </div>
        )}

        {/* Mobile Tab Switcher */}
        <div className="lg:hidden grid grid-cols-3 gap-1.5 rounded-2xl bg-obsidian-850/90 border border-white/[0.07] p-1">
          <button
            type="button"
            onClick={() => setMobileTab('player')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
              mobileTab === 'player'
                ? 'bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 text-white border border-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Player
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('playlist')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
              mobileTab === 'playlist'
                ? 'bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 text-white border border-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            Playlist ({room.tracks.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('devices')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
              mobileTab === 'devices'
                ? 'bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 text-white border border-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Devices ({room.devices.length})
          </button>
        </div>

        {/* Desktop 3-Column Studio Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Connected Devices */}
          <section className={`lg:col-span-3 ${mobileTab === 'devices' ? 'block' : 'hidden lg:block'}`}>
            <DeviceList
              devices={room.devices}
              youId={room.youId}
              isHost={room.isHost}
              hostOnlyControl={room.hostOnlyControl}
              connected={connected}
              onToggleHostOnly={room.toggleHostOnly}
            />
          </section>

          {/* Center: Visualizer + Telemetry + Desktop Player */}
          <section className={`lg:col-span-5 flex flex-col gap-4 ${mobileTab === 'player' ? 'flex' : 'hidden lg:flex'}`}>
            <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-widest text-cyan-400 font-semibold">
                    {isPlaying && connected
                      ? 'Now Playing · Synced'
                      : isPlaying
                        ? 'Now Playing · Reconnecting'
                        : room.activeTrack
                          ? 'Paused'
                          : 'Standby'}
                  </p>
                  <h1 className="text-lg sm:text-xl font-bold text-white truncate mt-0.5">
                    {room.activeTrack ? room.activeTrack.title : 'Waiting for a track'}
                  </h1>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {room.activeTrack
                      ? room.activeTrack.isDemo
                        ? room.activeTrack.artist || 'SyncBeat Synth Demo'
                        : `Shared by ${room.activeTrack.uploadedBy}`
                      : `Share code ${roomCode} to invite speakers`}
                  </p>
                </div>
                {room.tracks.length === 0 && (
                  <button
                    type="button"
                    disabled={!connected}
                    onClick={() => void room.addDemoTrack('pulse')}
                    className="shrink-0 rounded-xl border border-cyan-500/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    Try Demo
                  </button>
                )}
              </div>

              <Visualizer
                getAnalyser={room.getAnalyser}
                isPlaying={isPlaying}
                trackTitle={room.activeTrack?.title}
              />

              {/* Compact Clock Sync Telemetry Grid */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-obsidian-950/60 border border-white/[0.06] px-3 py-2">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 uppercase tracking-wider">
                    <Activity className="h-3 w-3 text-cyan-400" />
                    RTT
                  </div>
                  <p className="font-mono text-sm font-semibold text-white mt-0.5">
                    {room.syncStats.rttMs !== null ? `${Math.round(room.syncStats.rttMs)} ms` : '--'}
                  </p>
                </div>
                <div className="rounded-xl bg-obsidian-950/60 border border-white/[0.06] px-3 py-2">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 uppercase tracking-wider">
                    <Clock className="h-3 w-3 text-indigo-400" />
                    Offset
                  </div>
                  <p className="font-mono text-sm font-semibold text-white mt-0.5">
                    {room.syncStats.sampleCount > 0
                      ? `${room.syncStats.offsetMs >= 0 ? '+' : ''}${Math.round(room.syncStats.offsetMs)} ms`
                      : '--'}
                  </p>
                </div>
                <div className="rounded-xl bg-obsidian-950/60 border border-white/[0.06] px-3 py-2">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 uppercase tracking-wider">
                    <Users className="h-3 w-3 text-violet-400" />
                    Drift
                  </div>
                  <p className="font-mono text-sm font-semibold text-white mt-0.5">
                    {isPlaying ? `${room.driftMs >= 0 ? '+' : ''}${Math.round(room.driftMs)} ms` : '0 ms'}
                  </p>
                </div>
              </div>
            </div>

            {/* Desktop inline PlayerBar */}
            <div className="hidden lg:block">
              <PlayerBar
                activeTrack={room.activeTrack}
                playback={room.playback}
                canControl={room.canControl}
                disabled={!connected}
                volume={room.volume}
                muted={room.muted}
                calibrationMs={room.calibrationMs}
                getDisplayPositionSec={room.getDisplayPositionSec}
                onPlay={() => void room.play()}
                onPause={room.pause}
                onSeek={room.seek}
                onPrev={room.prevTrack}
                onNext={room.nextTrack}
                onVolumeChange={room.setVolume}
                onToggleMute={room.toggleMute}
                onCalibrationChange={room.setCalibrationMs}
              />
            </div>
          </section>

          {/* Right: Upload & Playlist */}
          <section className={`lg:col-span-4 ${mobileTab === 'playlist' ? 'block' : 'hidden lg:block'}`}>
            <PlaylistPanel
              tracks={room.tracks}
              activeTrackId={room.playback.trackId}
              isPlaying={isPlaying}
              canControl={room.canControl}
              connected={connected}
              uploading={room.uploading}
              uploadProgress={room.uploadProgress}
              onSelectTrack={(id) => void room.selectTrack(id, true)}
              onRemoveTrack={room.removeTrack}
              onUploadFile={(file) => void room.uploadAudioFile(file)}
              onAddDemoTrack={(preset) => void room.addDemoTrack(preset)}
            />
          </section>
        </div>
      </main>

      {/* Sticky Bottom PlayerBar for Mobile / Tablet */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 p-2 bg-obsidian-950/90 backdrop-blur-xl border-t border-white/[0.08]">
        <PlayerBar
          activeTrack={room.activeTrack}
          playback={room.playback}
          canControl={room.canControl}
          disabled={!connected}
          volume={room.volume}
          muted={room.muted}
          calibrationMs={room.calibrationMs}
          getDisplayPositionSec={room.getDisplayPositionSec}
          onPlay={() => void room.play()}
          onPause={room.pause}
          onSeek={room.seek}
          onPrev={room.prevTrack}
          onNext={room.nextTrack}
          onVolumeChange={room.setVolume}
          onToggleMute={room.toggleMute}
          onCalibrationChange={room.setCalibrationMs}
        />
      </div>

      {/* Toast Stack */}
      <div className="fixed top-16 right-4 z-50 flex flex-col gap-2 pointer-events-none max-w-xs w-full">
        {room.toasts.map((toast) => (
          <div
            key={toast.id}
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-xl ${
              toast.tone === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-200'
                : toast.tone === 'warning'
                  ? 'bg-amber-950/90 border-amber-500/30 text-amber-200'
                  : toast.tone === 'error'
                    ? 'bg-rose-950/90 border-rose-500/30 text-rose-200'
                    : 'bg-obsidian-800/95 border-white/15 text-slate-100'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
