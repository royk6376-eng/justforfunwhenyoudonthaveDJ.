'use client';

import { useEffect, useRef, useState } from 'react';
import { Search as SearchIcon, ZapIcon } from 'lucide-react';
import type { RoomApi } from './types';
import { QueueList } from './QueueList';

export function MainPanel({ room }: { room: RoomApi }) {
  const canMutate = room.canControl;
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrowDown, setArrowDown] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.activeElement === inputRef.current) {
          inputRef.current?.blur();
        }
        return;
      }
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (!canMutate) return;
        if (document.activeElement === inputRef.current) {
          inputRef.current?.blur();
        } else {
          inputRef.current?.focus();
          inputRef.current?.select();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [canMutate]);

  // Brief checkmark-style icon feedback when the filter is applied.
  useEffect(() => {
    if (!query.trim()) {
      setArrowDown(false);
      return;
    }
    setArrowDown(true);
    const timer = window.setTimeout(() => setArrowDown(false), 1200);
    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <div className="h-full w-full overflow-y-auto bg-gradient-to-b from-neutral-900/90 to-neutral-950 backdrop-blur-xl lg:flex-1">
      <div className="p-6 pt-4">
        <div className="relative mb-6 w-full">
          <div className="group relative">
            <div className="absolute left-3 top-1/2 h-5 -translate-y-1/2">
              {arrowDown ? (
                <div className="flex h-5 w-5 items-center justify-center">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-green-500" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              ) : (
                <div className="flex h-5 w-5 items-center justify-center">
                  <SearchIcon
                    className={`h-full w-full transition-colors duration-200 group-focus-within:text-white/80 ${
                      canMutate ? 'text-neutral-400' : 'text-neutral-600'
                    }`}
                  />
                </div>
              )}
            </div>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={!canMutate}
              placeholder={canMutate ? 'Filter tracks in this room…' : 'Search requires admin permissions'}
              aria-label="Filter the track queue"
              className={`h-10 w-full truncate rounded-lg border border-neutral-600/30 pl-10 pr-24 text-base font-normal transition-all duration-200 placeholder:text-neutral-400 focus:outline-none sm:pr-20 sm:text-sm ${
                canMutate
                  ? 'bg-white/10 text-white hover:bg-white/15 focus:bg-white/15 focus:ring-2 focus:ring-white/80'
                  : 'cursor-not-allowed bg-neutral-800/50 text-neutral-500 placeholder:text-neutral-600'
              }`}
            />
            <div className="pointer-events-none absolute right-1 top-1/2 flex w-12 -translate-y-1/2 items-center justify-center">
              <kbd
                className={`inline-flex h-6 items-center gap-0.5 rounded border border-neutral-600/50 bg-neutral-700/50 px-2 font-mono text-xs font-medium transition-colors duration-200 ${
                  canMutate ? 'text-neutral-400' : 'text-neutral-600 opacity-50'
                }`}
              >
                <span className="text-xs">⌘</span>K
              </kbd>
            </div>
          </div>
          <div className="ml-0.5 mt-2 flex items-center gap-1 font-mono text-[10px] text-neutral-500">
            <ZapIcon className="size-3 stroke-1 text-neutral-400" />
            <span>[LOCAL QUEUE FILTER]</span>
          </div>
        </div>
        <QueueList room={room} filterQuery={query} />
      </div>
    </div>
  );
}
