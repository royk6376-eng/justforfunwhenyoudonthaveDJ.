'use client';

import { useRef } from 'react';

interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  ariaLabel: string;
  className?: string;
  onValueChange: (value: number) => void;
  onValueCommit?: (value: number) => void;
}

/**
 * Beatsync-style slider: thin neutral track, white fill, hover-revealed white thumb.
 * Uses a transparent native range input on top for full mouse/touch/keyboard support.
 */
export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  ariaLabel,
  className = '',
  onValueChange,
  onValueCommit,
}: SliderProps) {
  const latestRef = useRef(value);
  const pct = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;

  const commit = () => {
    if (!disabled) onValueCommit?.(latestRef.current);
  };

  return (
    <div
      className={`group relative flex h-5 w-full touch-none select-none items-center ${
        disabled ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
      } ${className}`}
    >
      <div className="relative h-1 w-full grow rounded-full bg-neutral-500">
        <div
          className="absolute h-full rounded-full bg-white transition-colors group-hover:bg-primary-500 group-focus-within:bg-primary-500 group-active:bg-primary-500"
          style={{ width: `${pct}%` }}
        />
        <div
          className="pointer-events-none absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 group-active:opacity-100"
          style={{ left: `${pct}%` }}
        />
      </div>
      <input
        type="range"
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const next = Number(e.currentTarget.value);
          latestRef.current = next;
          onValueChange(next);
        }}
        onPointerUp={commit}
        onTouchEnd={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
    </div>
  );
}
