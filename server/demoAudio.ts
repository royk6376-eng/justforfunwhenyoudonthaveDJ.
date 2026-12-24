import type { DemoPreset } from '../shared/protocol';

/**
 * Pure TypeScript synthesized stereo WAV generator for original, royalty-free
 * demo tracks. Allows instant multi-device sync testing before uploading audio.
 */
const SAMPLE_RATE = 22050; // Compact size (~1.5 MB per 18s stereo WAV) for fast loading
const CHANNELS = 2;
const BITS_PER_SAMPLE = 16;

interface DemoMeta {
  title: string;
  artist: string;
  durationSec: number;
  bpm: number;
}

export const DEMO_TRACKS: Record<DemoPreset, DemoMeta> = {
  pulse: {
    title: 'Neon Pulse (Sync Demo)',
    artist: 'SyncBeat Synth Engine',
    durationSec: 16,
    bpm: 120,
  },
  aurora: {
    title: 'Aurora Drift (Sync Demo)',
    artist: 'SyncBeat Synth Engine',
    durationSec: 20,
    bpm: 96,
  },
};

const cachedBuffers = new Map<DemoPreset, Buffer>();

function writeWavHeader(dataLength: number, sampleRate: number, channels: number, bitsPerSample: number): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataLength, 40);

  return header;
}

function clampSample(value: number): number {
  if (value > 0.98) return 0.98;
  if (value < -0.98) return -0.98;
  return value;
}

function midiToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

// Deterministic pseudo-random noise for crisp hi-hat synthesis
function hashNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function generatePulseWav(): Buffer {
  const meta = DEMO_TRACKS.pulse;
  const totalFrames = Math.floor(meta.durationSec * SAMPLE_RATE);
  const dataLength = totalFrames * CHANNELS * (BITS_PER_SAMPLE / 8);
  const pcm = Buffer.alloc(dataLength);

  const beatDur = 60 / meta.bpm; // 0.5s
  const eighthDur = beatDur / 2;
  const chordRoots = [45, 41, 48, 43]; // A2, F2, C3, G2
  const arpOffsets = [0, 12, 7, 12, 15, 12, 10, 7];

  for (let i = 0; i < totalFrames; i++) {
    const t = i / SAMPLE_RATE;
    const beatIndex = Math.floor(t / beatDur);
    const beatPos = t % beatDur;
    const barIndex = Math.floor(beatIndex / 4) % chordRoots.length;
    const eighthIndex = Math.floor(t / eighthDur);
    const eighthPos = t % eighthDur;

    // Punchy four-on-the-floor kick (sharp attack makes sync drift easy to hear)
    const kickPitch = 52 + 110 * Math.exp(-beatPos * 28);
    const kickEnv = Math.exp(-beatPos * 9.5);
    const kick = Math.sin(2 * Math.PI * kickPitch * beatPos) * kickEnv * 0.62;

    // Subtle snare/clap on beats 2 and 4
    let clap = 0;
    if (beatIndex % 2 === 1) {
      const clapEnv = Math.exp(-beatPos * 22);
      clap = hashNoise(i) * clapEnv * 0.22;
    }

    // Crisp offbeat hi-hat click
    const isOffbeat = eighthIndex % 2 === 1;
    const hatEnv = Math.exp(-eighthPos * (isOffbeat ? 36 : 55));
    const hat = hashNoise(i + 1000) * hatEnv * (isOffbeat ? 0.14 : 0.06);

    // Bass groove
    const rootMidi = chordRoots[barIndex];
    const bassFreq = midiToFreq(rootMidi - 12);
    const bassEnv = Math.exp(-eighthPos * 5.2);
    const bassRaw = Math.sin(2 * Math.PI * bassFreq * t) + 0.35 * Math.sin(4 * Math.PI * bassFreq * t);
    const bass = bassRaw * bassEnv * 0.24;

    // Stereo arpeggio synth
    const arpNote = rootMidi + 12 + arpOffsets[eighthIndex % arpOffsets.length];
    const arpFreq = midiToFreq(arpNote);
    const arpEnv = Math.exp(-eighthPos * 6.8) * (1 - Math.exp(-eighthPos * 120));
    const arpLeft = (Math.sin(2 * Math.PI * arpFreq * t) + 0.25 * Math.sin(4 * Math.PI * arpFreq * t)) * arpEnv * 0.2;
    const arpRight = (Math.sin(2 * Math.PI * (arpFreq * 1.003) * t) + 0.25 * Math.sin(4 * Math.PI * arpFreq * t)) * arpEnv * 0.2;

    // Soft master fade in/out for seamless loop boundaries
    const fadeIn = Math.min(1, t / 0.03);
    const fadeOut = Math.min(1, (meta.durationSec - t) / 0.08);
    const master = fadeIn * fadeOut;

    const left = clampSample((kick + clap + hat * 0.9 + bass + arpLeft) * master);
    const right = clampSample((kick + clap + hat * 1.1 + bass + arpRight) * master);

    const offset = i * 4;
    pcm.writeInt16LE(Math.round(left * 32767), offset);
    pcm.writeInt16LE(Math.round(right * 32767), offset + 2);
  }

  return Buffer.concat([writeWavHeader(dataLength, SAMPLE_RATE, CHANNELS, BITS_PER_SAMPLE), pcm]);
}

function generateAuroraWav(): Buffer {
  const meta = DEMO_TRACKS.aurora;
  const totalFrames = Math.floor(meta.durationSec * SAMPLE_RATE);
  const dataLength = totalFrames * CHANNELS * (BITS_PER_SAMPLE / 8);
  const pcm = Buffer.alloc(dataLength);

  const beatDur = 60 / meta.bpm;
  const chords = [
    [57, 60, 64, 67], // Am7
    [53, 57, 60, 64], // Fmaj7
    [55, 59, 62, 67], // G6
    [52, 55, 59, 62], // Em7
  ];

  for (let i = 0; i < totalFrames; i++) {
    const t = i / SAMPLE_RATE;
    const beatIndex = Math.floor(t / beatDur);
    const beatPos = t % beatDur;
    const barPos = t % (beatDur * 4);
    const chord = chords[Math.floor(beatIndex / 4) % chords.length];

    // Warm sub pulse on beat 1 and 3
    let kick = 0;
    if (beatIndex % 2 === 0) {
      const kFreq = 46 + 75 * Math.exp(-beatPos * 20);
      kick = Math.sin(2 * Math.PI * kFreq * beatPos) * Math.exp(-beatPos * 7) * 0.48;
    }

    // Gentle rim tick on every beat for clear phase alignment
    const rim = Math.sin(2 * Math.PI * 1120 * beatPos) * Math.exp(-beatPos * 45) * 0.14;

    // Lush chord pad
    let padL = 0;
    let padR = 0;
    const padEnv = Math.min(1, barPos / 0.25) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.5 * t));
    for (let c = 0; c < chord.length; c++) {
      const f = midiToFreq(chord[c]);
      padL += Math.sin(2 * Math.PI * (f * 0.998) * t);
      padR += Math.sin(2 * Math.PI * (f * 1.002) * t);
    }
    padL = (padL / chord.length) * padEnv * 0.28;
    padR = (padR / chord.length) * padEnv * 0.28;

    // Bell melody every 2 beats
    const melodyIdx = Math.floor(beatIndex / 2) % chord.length;
    const bellPos = t % (beatDur * 2);
    const bellFreq = midiToFreq(chord[melodyIdx] + 12);
    const bell = Math.sin(2 * Math.PI * bellFreq * bellPos) * Math.exp(-bellPos * 4.2) * 0.22;

    const fadeIn = Math.min(1, t / 0.05);
    const fadeOut = Math.min(1, (meta.durationSec - t) / 0.12);
    const master = fadeIn * fadeOut;

    const left = clampSample((kick + rim + padL + bell * 0.9) * master);
    const right = clampSample((kick + rim + padR + bell * 1.1) * master);

    const offset = i * 4;
    pcm.writeInt16LE(Math.round(left * 32767), offset);
    pcm.writeInt16LE(Math.round(right * 32767), offset + 2);
  }

  return Buffer.concat([writeWavHeader(dataLength, SAMPLE_RATE, CHANNELS, BITS_PER_SAMPLE), pcm]);
}

export function getDemoTrackBuffer(preset: DemoPreset): Buffer {
  const existing = cachedBuffers.get(preset);
  if (existing) return existing;

  const generated = preset === 'aurora' ? generateAuroraWav() : generatePulseWav();
  cachedBuffers.set(preset, generated);
  return generated;
}
