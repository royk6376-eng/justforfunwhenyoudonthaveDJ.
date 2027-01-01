'use client';

import { useState } from 'react';
import { ChevronsLeft, ChevronsRight, Minus, Plus, Timer } from 'lucide-react';
import { MetronomeIcon } from '@/components/icons/SocialIcons';
import type { RoomApi } from './types';

const STEP_OPTIONS = [10, 50, 100] as const;
const MAX_NUDGE_MS = 200;

function useNudge(room: RoomApi) {
  const [stepIndex, setStepIndex] = useState(1); // default 50ms
  const step = STEP_OPTIONS[stepIndex];
  const cycleStep = () => setStepIndex((i) => (i + 1) % STEP_OPTIONS.length);

  // Negative calibration plays earlier, positive plays later (matches Beatsync's nudge display).
  const valueMs = Math.round(room.calibrationMs);
  const nudgeEarlier = () => room.setCalibrationMs(Math.max(-MAX_NUDGE_MS, valueMs - step));
  const nudgeLater = () => room.setCalibrationMs(Math.min(MAX_NUDGE_MS, valueMs + step));

  return { step, cycleStep, valueMs, nudgeEarlier, nudgeLater };
}

function valueColor(valueMs: number): string {
  if (valueMs < 0) return 'text-green-500/70';
  if (valueMs > 0) return 'text-red-500/70';
  return 'text-neutral-400';
}

function formatNudge(valueMs: number): string {
  return `${valueMs >= 0 ? '+' : ''}${valueMs}ms`;
}

/** Toggles the synced beat-flash metronome (120 BPM grid derived from server time). */
function MetronomeButton({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={enabled ? 'Stop metronome flash' : 'Flash on every beat to compare speakers'}
      className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[9px] transition-colors ${
        enabled
          ? 'bg-neutral-700 text-white'
          : 'bg-neutral-800 text-neutral-500 hover:bg-neutral-700 hover:text-neutral-300'
      }`}
    >
      <MetronomeIcon size={11} />
      <span>metronome</span>
    </button>
  );
}

export function NudgeControl({
  room,
  metronomeOn,
  onToggleMetronome,
}: {
  room: RoomApi;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
}) {
  const { step, cycleStep, valueMs, nudgeEarlier, nudgeLater } = useNudge(room);

  return (
    <div className="bs-fade-in flex flex-col items-start gap-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={nudgeEarlier}
          title="Play earlier"
          className="rounded-sm p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </button>
        <span className={`min-w-[3.5rem] text-center font-mono text-[11px] tabular-nums ${valueColor(valueMs)}`}>
          {formatNudge(valueMs)}
        </span>
        <button
          type="button"
          onClick={nudgeLater}
          title="Play later"
          className="rounded-sm p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={cycleStep}
          title="Click to change step size"
          className="flex size-6 cursor-pointer items-center justify-center rounded-full bg-neutral-800 font-mono text-[9px] text-neutral-500 transition-colors hover:bg-neutral-700 hover:text-neutral-300"
        >
          {step}
        </button>
      </div>
      <MetronomeButton enabled={metronomeOn} onToggle={onToggleMetronome} />
    </div>
  );
}

export function MobileNudgeControl({
  room,
  metronomeOn,
  onToggleMetronome,
}: {
  room: RoomApi;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
}) {
  const { step, cycleStep, valueMs, nudgeEarlier, nudgeLater } = useNudge(room);

  return (
    <div>
      <div className="flex items-center justify-between px-4 pt-3">
        <h2 className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-neutral-500">
          <Timer className="h-3.5 w-3.5" />
          <span>Timing Nudge</span>
        </h2>
        <button
          type="button"
          onClick={cycleStep}
          className="rounded bg-neutral-800 px-2 py-0.5 font-mono text-[10px] text-neutral-500 transition-colors active:bg-neutral-700"
        >
          {step}ms step
        </button>
      </div>
      <div className="px-4 pb-3">
        <div className="mt-2.5 flex items-center gap-3">
          <button
            type="button"
            onClick={nudgeLater}
            title="Play later"
            className="rounded-md p-2 text-neutral-400 transition-colors active:bg-neutral-800 active:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className={`flex-1 text-center font-mono text-sm tabular-nums ${valueColor(valueMs)}`}>
            {formatNudge(valueMs)}
          </span>
          <button
            type="button"
            onClick={nudgeEarlier}
            title="Play earlier"
            className="rounded-md p-2 text-neutral-400 transition-colors active:bg-neutral-800 active:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3">
          <MetronomeButton enabled={metronomeOn} onToggle={onToggleMetronome} />
        </div>
      </div>
    </div>
  );
}
