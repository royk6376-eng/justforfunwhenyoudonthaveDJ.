'use client';

import { useEffect, useRef, useState } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  maxLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
}

/**
 * 6-slot one-time-code input styled after Beatsync's OTP field.
 * A transparent native input (numeric keyboard + one-time-code autofill) sits on
 * top of the slot visuals so typing, backspace, paste and mobile keyboards all work.
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  maxLength = 6,
  autoFocus = false,
  disabled = false,
}: OtpInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!autoFocus) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [autoFocus]);

  const activeIndex = focused ? Math.min(value.length, maxLength - 1) : -1;

  return (
    <div
      className="relative flex cursor-text items-center justify-center"
      onMouseDown={(e) => {
        if (e.target !== inputRef.current) {
          e.preventDefault();
          inputRef.current?.focus();
        }
      }}
    >
      <div className="otp-row flex items-center gap-2">
        {Array.from({ length: maxLength }).map((_, index) => {
          const char = value[index];
          const active = index === activeIndex;
          const showCaret = active && value.length < maxLength;

          return (
            <div
              key={index}
              data-active={active ? 'true' : 'false'}
              className={`relative flex h-10 w-9 items-center justify-center border-y border-r border-neutral-700 bg-neutral-800/80 text-base text-white shadow-sm outline-none transition-all duration-200 first:rounded-l-md first:border-l last:rounded-r-md ${
                active ? 'z-10 border-neutral-500 bg-neutral-800 ring-[3px] ring-neutral-500/40' : ''
              }`}
            >
              {char ?? ''}
              {showCaret && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-4 w-px animate-caret-blink bg-foreground" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        maxLength={maxLength}
        value={value}
        disabled={disabled}
        aria-label="Room code"
        data-lpignore="true"
        data-1p-ignore="true"
        data-form-type="other"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, maxLength);
          onChange(next);
          if (next.length === maxLength) onComplete?.(next);
        }}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent opacity-0 outline-none disabled:cursor-not-allowed"
      />
    </div>
  );
}
