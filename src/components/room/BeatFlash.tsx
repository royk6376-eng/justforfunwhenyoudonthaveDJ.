'use client';

import { useEffect, useRef, useState } from 'react';

const BPM = 55;
const BEAT_INTERVAL_MS = 60000 / BPM;

const HORIZONTAL_GRADIENT = 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,1) 50%, transparent 100%)';
const VERTICAL_GRADIENT = 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,1) 50%, transparent 100%)';
const EDGE_GLOW = '0 0 20px 4px rgba(255,255,255,0.4), 0 0 50px 10px rgba(255,255,255,0.15)';

const EDGES = [
  { edge: 'top', className: 'absolute left-0 right-0 top-0 h-[2px] origin-center', background: HORIZONTAL_GRADIENT, axis: 'X' },
  { edge: 'bottom', className: 'absolute bottom-0 left-0 right-0 h-[2px] origin-center', background: HORIZONTAL_GRADIENT, axis: 'X' },
  { edge: 'left', className: 'absolute bottom-0 left-0 top-0 w-[2px] origin-center', background: VERTICAL_GRADIENT, axis: 'Y' },
  { edge: 'right', className: 'absolute bottom-0 right-0 top-0 w-[2px] origin-center', background: VERTICAL_GRADIENT, axis: 'Y' },
] as const;

/**
 * Synced beat flash — edges pulse on a 55 BPM grid derived from the room clock,
 * matching Beatsync's metronome visual so speakers can be compared by eye.
 */
export function BeatFlash({ active, offsetMs }: { active: boolean; offsetMs: number }) {
  const [beatKey, setBeatKey] = useState(0);
  const offsetRef = useRef(offsetMs);
  offsetRef.current = offsetMs;

  useEffect(() => {
    if (!active) return;
    let lastBeat = Math.floor((Date.now() + offsetRef.current) / BEAT_INTERVAL_MS);
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      const beatIndex = Math.floor((Date.now() + offsetRef.current) / BEAT_INTERVAL_MS);
      if (beatIndex !== lastBeat) {
        lastBeat = beatIndex;
        setBeatKey((k) => k + 1);
      }
    }, 10);
    return () => window.clearInterval(interval);
  }, [active]);

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      {EDGES.map(({ edge, className, background, axis }) => (
        <div
          key={`${beatKey}-${edge}`}
          className={className}
          style={{
            background,
            boxShadow: EDGE_GLOW,
            animation: 'bs-beat-edge-flash 0.5s ease-out forwards',
            transform: `scale${axis}(0.3)`,
          }}
        />
      ))}
    </div>
  );
}
