'use client';

import { useState } from 'react';
import { MessageCircle, Rotate3D } from 'lucide-react';
import type { RoomApi } from './types';
import { ChatPanel } from './ChatPanel';
import { SpatialPanel } from './SpatialPanel';

type RightTab = 'chat' | 'spatial';

export function RightPanel({ room }: { room: RoomApi }) {
  const [tab, setTab] = useState<RightTab>('chat');

  return (
    <div className="flex h-full w-full flex-col border-l border-neutral-800/50 bg-neutral-900/50 backdrop-blur-md lg:w-80 lg:flex-shrink-0">
      <div className="flex-shrink-0 p-2 pb-0">
        <div className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-neutral-900 p-[3px]">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-sm font-medium transition-[color,box-shadow] focus-visible:outline-none ${
              tab === 'chat'
                ? 'border-neutral-800 bg-neutral-800/30 text-white shadow-sm'
                : 'border-transparent text-neutral-400'
            }`}
          >
            <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
            Chat
          </button>
          <button
            type="button"
            onClick={() => setTab('spatial')}
            className={`inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-sm font-medium transition-[color,box-shadow] focus-visible:outline-none ${
              tab === 'spatial'
                ? 'border-neutral-800 bg-neutral-800/30 text-white shadow-sm'
                : 'border-transparent text-neutral-400'
            }`}
          >
            <Rotate3D className="mr-1.5 h-3.5 w-3.5" />
            Spatial
          </button>
        </div>
      </div>
      <div className="relative">
        <div className="h-px w-full shrink-0 bg-neutral-800/50" />
      </div>
      <div className="flex-1 overflow-hidden">
        {tab === 'chat' ? (
          <ChatPanel room={room} />
        ) : (
          <div className="h-full overflow-auto">
            <SpatialPanel room={room} />
          </div>
        )}
      </div>
    </div>
  );
}
