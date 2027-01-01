import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-geist-mono)', 'ui-monospace', 'monospace'],
        geist: ['var(--font-geist-sans)', 'var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      colors: {
        background: '#0a0a0a',
        foreground: '#fafafa',
        // Beatsync dark theme tokens (shadcn-style near-white primary + green accent scale)
        primary: {
          DEFAULT: '#fafafa',
          foreground: '#171717',
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },
        // Legacy SyncBeat palette retained for older components
        obsidian: {
          950: '#05070d',
          900: '#07090f',
          850: '#0b101b',
          800: '#0f1625',
          700: '#182235',
          600: '#24314a',
        },
        pulse: {
          cyan: '#06b6d4',
          indigo: '#6366f1',
          violet: '#8b5cf6',
        },
      },
      animation: {
        'pulse-slow': 'pulse 3.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        float: 'float 6s ease-in-out infinite',
        'ring-expand': 'ringExpand 2.4s ease-out infinite',
        'caret-blink': 'caret-blink 1.25s ease-out infinite',
        'sound-wave-1': 'sound-wave-1 1.2s ease-in-out infinite',
        'sound-wave-2': 'sound-wave-2 1.4s ease-in-out infinite',
        'sound-wave-3': 'sound-wave-3 1s ease-in-out infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        ringExpand: {
          '0%': { transform: 'scale(0.9)', opacity: '0.7' },
          '100%': { transform: 'scale(1.45)', opacity: '0' },
        },
        'caret-blink': {
          '0%': { opacity: '1' },
          '20%': { opacity: '0' },
          '50%': { opacity: '0' },
          '70%': { opacity: '1' },
          '100%': { opacity: '1' },
        },
        'sound-wave-1': {
          '0%, 100%': { height: '40%' },
          '50%': { height: '70%' },
        },
        'sound-wave-2': {
          '0%, 100%': { height: '80%' },
          '50%': { height: '40%' },
        },
        'sound-wave-3': {
          '0%, 100%': { height: '60%' },
          '33%': { height: '80%' },
          '66%': { height: '30%' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
