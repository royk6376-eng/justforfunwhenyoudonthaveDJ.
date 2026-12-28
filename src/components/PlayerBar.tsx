'use client';

import { useEffect, useState } from 'react';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlaybackState, Track } from '@shared/protocol';
import { formatTime } from '@/lib/username';

interface PlayerBarProps {
  activeTrack: Track | null;
  playback: PlaybackState;
  canControl: boolean;
  disabled?: boolean;
  volume: number;
  muted: boolean;
  calibrationMs: number;
  getDisplayPositionSec: () => number;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (positionSec: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onCalibrationChange: (ms: number) => void;
}

export function PlayerBar({
  activeTrack,
  playback,
  canControl,
  disabled = false,
  volume,
  muted,
  calibrationMs,
  getDisplayPositionSec,
  onPlay,
  onPause,
  onSeek,
  onPrev,
  onNext,
  onVolumeChange,
  onToggleMute,
  onCalibrationChange,
}: PlayerBarProps) {
  const [displayPos, setDisplayPos] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragPos, setDragPos] = useState(0);
  const [showCalib, setShowCalib] = useState(false);

  const isPlaying = playback.status === 'playing';
  const duration = activeTrack?.durationSec && activeTrack.durationSec > 0 ? activeTrack.durationSec : 0;

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      if (!isDragging) {
        setDisplayPos(getDisplayPositionSec());
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [getDisplayPositionSec, isDragging]);

  const effectivePos = isDragging ? dragPos : displayPos;
  const maxSeek = duration > 0 ? duration : 100;

  return (
    <div className="glass-panel rounded-2xl p-4 flex flex-col gap-3">
      {/* Seek Bar */}
      <div className="flex flex-col gap-1.5">
        <input
          type="range"
          min={0}
          max={maxSeek}
          step={0.1}
          value={Math.min(effectivePos, maxSeek)}
          disabled={!activeTrack || !canControl || disabled}
          aria-label="Seek audio position"
          onPointerDown={() => {
            setIsDragging(true);
            setDragPos(displayPos);
          }}
          onChange={(e) => {
            const val = Number(e.target.value);
            setDragPos(val);
            if (!isDragging) {
              setDisplayPos(val);
              onSeek(val);
            }
          }}
          onPointerUp={() => {
            setIsDragging(false);
            setDisplayPos(dragPos);
            onSeek(dragPos);
          }}
          onKeyUp={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              onSeek(Number((e.target as HTMLInputElement).value));
            }
          }}
          className="sb-slider w-full disabled:opacity-40"
        />
        <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
          <span>{formatTime(effectivePos)}</span>
          <span>{duration > 0 ? formatTime(duration) : '--:--'}</span>
        </div>
      </div>

      {/* Main Transport + Volume */}
      <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 order-1">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {activeTrack ? activeTrack.title : 'Ready to Sync'}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {activeTrack
                ? activeTrack.isDemo
                  ? activeTrack.artist || 'SyncBeat Demo'
                  : `Uploaded by ${activeTrack.uploadedBy}`
                : 'Add a song or demo beat'}
            </p>
          </div>
        </div>

        {/* Center Transport Controls */}
        <div className="flex items-center justify-center gap-2.5 order-2">
          <button
            type="button"
            disabled={!canControl || !activeTrack || disabled}
            onClick={onPrev}
            aria-label="Previous track"
            className="h-10 w-10 rounded-full flex items-center justify-center text-slate-300 bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-35 transition"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!canControl || disabled}
            onClick={isPlaying ? onPause : onPlay}
            aria-label={isPlaying ? 'Pause all devices' : 'Play on all devices'}
            className="h-12 w-12 rounded-full flex items-center justify-center text-white bg-gradient-to-br from-cyan-400 via-indigo-500 to-violet-500 shadow-lg shadow-cyan-500/30 hover:brightness-110 active:scale-95 disabled:opacity-40 transition"
          >
            {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            disabled={!canControl || !activeTrack || disabled}
            onClick={onNext}
            aria-label="Next track"
            className="h-10 w-10 rounded-full flex items-center justify-center text-slate-300 bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-35 transition"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        {/* Right Volume & Calibration */}
        <div className="flex items-center justify-end gap-2 flex-1 order-3">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute local device' : 'Mute local device'}
            className="p-2 rounded-lg text-slate-300 hover:bg-white/[0.08] transition"
          >
            {muted || volume === 0 ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            aria-label="Local volume"
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="sb-slider w-20 hidden sm:block"
          />
          <button
            type="button"
            onClick={() => setShowCalib((s) => !s)}
            title="Bluetooth / speaker latency calibration"
            aria-label="Latency calibration"
            className={`p-2 rounded-lg transition ${
              showCalib || calibrationMs !== 0
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Expandable Hardware Latency Calibration */}
      {showCalib && (
        <div className="rounded-xl bg-obsidian-950/65 border border-white/[0.07] px-3.5 py-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium">Speaker / Bluetooth Delay Offset</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-cyan-300">
                {calibrationMs > 0 ? '+' : ''}{calibrationMs} ms
              </span>
              {calibrationMs !== 0 && (
                <button
                  type="button"
                  onClick={() => onCalibrationChange(0)}
                  className="text-[11px] text-slate-400 hover:text-white underline"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={-200}
            max={200}
            step={5}
            value={calibrationMs}
            aria-label="Speaker delay calibration in milliseconds"
            onChange={(e) => onCalibrationChange(Number(e.target.value))}
            className="sb-slider w-full"
          />
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>−200ms (Earlier for BT lag)</span>
            <span>0ms</span>
            <span>+200ms (Later)</span>
          </div>
        </div>
      )}
    </div>
  );
}
