'use client';

import { useRef, useState } from 'react';
import { Music2, Play, Sparkles, Trash2, Upload, Loader2 } from 'lucide-react';
import type { DemoPreset, Track } from '@shared/protocol';
import { formatBytes, formatTime } from '@/lib/username';

interface PlaylistPanelProps {
  tracks: Track[];
  activeTrackId: string | null;
  isPlaying: boolean;
  canControl: boolean;
  connected: boolean;
  uploading: boolean;
  uploadProgress: number;
  onSelectTrack: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onUploadFile: (file: File) => void;
  onAddDemoTrack: (preset: DemoPreset) => void;
}

export function PlaylistPanel({
  tracks,
  activeTrackId,
  isPlaying,
  canControl,
  connected,
  uploading,
  uploadProgress,
  onSelectTrack,
  onRemoveTrack,
  onUploadFile,
  onAddDemoTrack,
}: PlaylistPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!connected) return;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => onUploadFile(file));
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="glass-panel rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Playlist & Audio</h2>
          <p className="text-xs text-slate-400">
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} queued
          </p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || !connected}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition min-h-[36px]"
        >
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          <span>{uploading ? `${uploadProgress}%` : 'Upload'}</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm,.opus"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (connected) inputRef.current?.click();
        }}
        aria-disabled={!connected}
        className={`rounded-xl border border-dashed px-3 py-3 text-center transition ${
          !connected
            ? 'border-white/10 bg-obsidian-950/30 text-slate-500 cursor-not-allowed opacity-60'
            : dragOver
              ? 'border-cyan-400 bg-cyan-500/10 text-cyan-200 cursor-pointer'
              : 'border-white/15 bg-obsidian-950/40 text-slate-400 hover:border-cyan-500/40 hover:text-slate-300 cursor-pointer'
        }`}
      >
        <p className="text-xs font-medium">Drop MP3, WAV, OGG, M4A, or FLAC here</p>
        <p className="text-[11px] opacity-75 mt-0.5">Synced straight to every speaker in the room</p>
        {uploading && (
          <div className="mt-2 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        )}
      </div>

      {/* Instant Demo Beat Loaders */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!connected}
          onClick={() => onAddDemoTrack('pulse')}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-2 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Demo: Neon Pulse
        </button>
        <button
          type="button"
          disabled={!connected}
          onClick={() => onAddDemoTrack('aurora')}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-2 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Demo: Aurora Drift
        </button>
      </div>

      {/* Track List */}
      <div className="flex flex-col gap-1.5 max-h-[280px] overflow-y-auto pr-0.5">
        {tracks.map((track) => {
          const isActive = track.id === activeTrackId;
          return (
            <div
              key={track.id}
              className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                isActive
                  ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/10 border-cyan-400/35'
                  : 'bg-obsidian-950/50 border-white/[0.05] hover:border-white/[0.12]'
              }`}
            >
              <button
                type="button"
                disabled={!canControl || !connected}
                onClick={() => onSelectTrack(track.id)}
                className="flex flex-1 items-center gap-2.5 min-w-0 text-left disabled:cursor-default disabled:opacity-50"
              >
                <div
                  className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'bg-white/[0.06] text-slate-400 group-hover:text-white'
                  }`}
                >
                  {isActive && isPlaying ? (
                    <span className="flex items-end gap-[2px] h-3.5">
                      <span className="w-[3px] bg-cyan-300 rounded-full h-2 animate-pulse" />
                      <span className="w-[3px] bg-indigo-300 rounded-full h-3.5 animate-pulse [animation-delay:150ms]" />
                      <span className="w-[3px] bg-violet-300 rounded-full h-2.5 animate-pulse [animation-delay:300ms]" />
                    </span>
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs sm:text-sm font-medium truncate ${isActive ? 'text-cyan-100' : 'text-slate-100'}`}>
                    {track.title}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {track.isDemo ? 'Built-in Synth Demo' : `by ${track.uploadedBy}`} · {formatBytes(track.sizeBytes)}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                  {track.durationSec > 0 ? formatTime(track.durationSec) : '--:--'}
                </span>
              </button>

              {canControl && (
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onRemoveTrack(track.id)}
                  aria-label={`Remove ${track.title}`}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {tracks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-center text-slate-400 gap-2">
            <Music2 className="h-6 w-6 opacity-40" />
            <p className="text-xs">No tracks yet. Upload an MP3 or try a demo beat above.</p>
          </div>
        )}
      </div>
    </div>
  );
}
