'use client';

import { useEffect, useRef } from 'react';

interface VisualizerProps {
  getAnalyser: () => AnalyserNode | null;
  isPlaying: boolean;
  trackTitle?: string | null;
}

export function Visualizer({ getAnalyser, isPlaying, trackTitle }: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const bars = 44;
    let freqData = new Uint8Array(64);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      ctx.clearRect(0, 0, width, height);

      phase += isPlaying ? 0.055 : 0.018;

      const analyser = getAnalyser();
      let hasSignal = false;
      if (analyser && isPlaying) {
        if (freqData.length !== analyser.frequencyBinCount) {
          freqData = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(freqData);
        for (let i = 0; i < Math.min(20, freqData.length); i++) {
          if (freqData[i] > 8) {
            hasSignal = true;
            break;
          }
        }
      }

      const gap = 4;
      const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);
      const centerY = height / 2;
      const maxBarHalf = height * 0.42;

      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, '#06b6d4');
      grad.addColorStop(0.5, '#6366f1');
      grad.addColorStop(1, '#a78bfa');

      for (let i = 0; i < bars; i++) {
        const normPos = i / (bars - 1);
        const envelope = Math.sin(normPos * Math.PI); // Taper edges softly
        let level = 0;

        if (hasSignal) {
          // Mirror low-mid frequencies symmetrically from center
          const distFromCenter = Math.abs(normPos - 0.5) * 2;
          const bin = Math.min(freqData.length - 1, Math.floor(distFromCenter * (freqData.length * 0.65)));
          level = (freqData[bin] / 255) * (0.35 + 0.65 * envelope);
        } else if (isPlaying) {
          // Gentle rhythmic pulse fallback if AudioContext is awaiting unlock
          level = (0.28 + 0.25 * Math.sin(phase * 2.4 + i * 0.35) + 0.16 * Math.cos(phase * 1.1 - i * 0.2)) * envelope;
        } else {
          // Calm ambient standby wave
          level = (0.1 + 0.08 * Math.sin(phase + i * 0.28)) * (0.3 + 0.7 * envelope);
        }

        const halfH = Math.max(3, level * maxBarHalf);
        const x = i * (barWidth + gap);
        const y = centerY - halfH;

        ctx.fillStyle = grad;
        ctx.globalAlpha = isPlaying ? 0.55 + level * 0.45 : 0.28 + level * 0.35;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, halfH * 2, barWidth / 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [getAnalyser, isPlaying]);

  return (
    <div className="relative w-full h-36 sm:h-48 rounded-2xl overflow-hidden bg-obsidian-950/70 border border-white/[0.06] flex items-center justify-center">
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          isPlaying ? 'opacity-100' : 'opacity-25'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(6,182,212,0.16), rgba(99,102,241,0.08) 45%, transparent 72%)',
        }}
      />
      <canvas ref={canvasRef} className="w-full h-full relative z-10 px-4" />
      {!trackTitle && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span className="text-xs sm:text-sm text-slate-400/90 bg-obsidian-900/70 px-4 py-1.5 rounded-full border border-white/[0.08]">
            Upload audio or load a demo beat to begin
          </span>
        </div>
      )}
    </div>
  );
}
