'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MessageCircle } from 'lucide-react';
import type { ChatMessage } from '@shared/protocol';
import type { RoomApi } from './types';

const MESSAGE_GROUP_TIME_WINDOW_MS = 60 * 1000;
const TIMESTAMP_GAP_THRESHOLD_MS = 60 * 1000;

function formatChatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function ChatPanel({ room }: { room: RoomApi }) {
  const [message, setMessage] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevCountRef = useRef(0);
  const snapshotRef = useRef(0);

  const messages = room.chatMessages;
  const creatorId = useMemo(() => room.devices.find((d) => d.isHost)?.id ?? null, [room.devices]);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollTo({ top: el.scrollHeight, behavior });
      setIsUserScrolling(false);
      setNewMessageCount(0);
      snapshotRef.current = messages.length;
      prevCountRef.current = messages.length;
    },
    [messages.length]
  );

  // Auto-scroll on new messages if the user hasn't scrolled up.
  useEffect(() => {
    const hasNew = messages.length > prevCountRef.current;
    if (hasNew) {
      if (!isUserScrolling) {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      } else {
        setNewMessageCount(Math.max(0, messages.length - snapshotRef.current));
      }
    }
    prevCountRef.current = messages.length;
  }, [messages, isUserScrolling]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.clientHeight - el.scrollTop < 80;
    if (atBottom) {
      setIsUserScrolling(false);
      setNewMessageCount(0);
      snapshotRef.current = messages.length;
    } else {
      if (!isUserScrolling) snapshotRef.current = messages.length;
      setIsUserScrolling(true);
    }
  };

  const handleSend = () => {
    const text = message.trim();
    if (!text || isComposing) return;
    const ok = room.sendChatMessage(text);
    if (!ok) return;
    setMessage('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    requestAnimationFrame(() => scrollToBottom('auto'));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  // Group consecutive messages from the same sender within 1 minute.
  const groups = useMemo(() => {
    const result: ChatMessage[][] = [];
    for (const msg of messages) {
      const lastGroup = result[result.length - 1];
      const lastMsg = lastGroup?.[lastGroup.length - 1];
      if (lastGroup && lastMsg && lastMsg.clientId === msg.clientId && msg.sentAt - lastMsg.sentAt < MESSAGE_GROUP_TIME_WINDOW_MS) {
        lastGroup.push(msg);
      } else {
        result.push([msg]);
      }
    }
    return result;
  }, [messages]);

  return (
    <div className="relative h-full overflow-hidden">
      <div className="h-full pb-[60px]">
        <div ref={scrollRef} onScroll={handleScroll} className="h-full overflow-y-auto px-2 pt-3">
          {messages.length === 0 ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
              <MessageCircle className="mb-3 h-12 w-12 text-neutral-700" />
              <h3 className="mb-1 text-sm font-medium text-neutral-400">No messages yet</h3>
              <p className="text-xs text-neutral-600">Start the conversation</p>
            </div>
          ) : null}

          <div className="space-y-2 pb-2">
            {groups.map((group, groupIndex) => {
              const first = group[0];
              const isOwn = first.clientId === room.youId;
              const isFirstGroup = groupIndex === 0;
              const prevGroup = groupIndex > 0 ? groups[groupIndex - 1] : null;
              const prevMsg = prevGroup ? prevGroup[prevGroup.length - 1] : null;
              const showTimestamp =
                isFirstGroup || (prevMsg !== null && first.sentAt - prevMsg.sentAt > TIMESTAMP_GAP_THRESHOLD_MS);
              const senderIsCreator = creatorId !== null && first.clientId === creatorId;

              return (
                <div key={`group-${first.id}`} className="space-y-0.5">
                  {showTimestamp ? (
                    <div className="flex items-center justify-center py-1">
                      <span className="text-[10px] font-medium text-neutral-500">
                        {formatChatTimestamp(first.sentAt)}
                      </span>
                    </div>
                  ) : null}

                  <div className={`flex w-full min-w-0 flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
                    {!isOwn ? (
                      <span className="mb-0.5 ml-1 text-[10px] text-neutral-500">
                        {first.username}
                        {senderIsCreator ? (
                          <span className="ml-0.5 rounded bg-sky-500/15 px-0.5 font-semibold text-sky-400">
                            Creator
                          </span>
                        ) : null}
                      </span>
                    ) : null}

                    <div className={`flex max-w-[85%] flex-col gap-[1px] ${isOwn ? 'items-end' : 'items-start'}`}>
                      {group.map((msg) => {
                        const msgIsCreator = creatorId !== null && msg.clientId === creatorId;
                        const bubbleColor = msgIsCreator
                          ? 'bg-sky-700 text-white'
                          : isOwn
                            ? 'bg-green-700 text-white'
                            : 'bg-neutral-800 text-neutral-200';
                        return (
                          <div
                            key={msg.id}
                            className={`bs-rise-in rounded-2xl px-3 py-1.5 text-sm ${bubbleColor}`}
                          >
                            <p className="wrap-anywhere whitespace-pre-wrap">{msg.text}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {isUserScrolling && newMessageCount > 0 ? (
        <button
          type="button"
          onClick={() => scrollToBottom()}
          className="absolute bottom-[76px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full bg-green-800 px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-green-900/40 transition-colors duration-500 hover:bg-green-700"
        >
          <ChevronDown className="h-3 w-3" />
          {newMessageCount === 1 ? '1 new message' : `${newMessageCount} new messages`}
        </button>
      ) : null}

      <div className="absolute bottom-0 left-0 right-0 z-10 border-t border-neutral-800/50 bg-neutral-900 p-2 pt-3">
        <div className="flex items-end gap-2">
          <div className="relative flex-1">
            <textarea
              ref={textareaRef}
              value={message}
              rows={1}
              onChange={(e) => {
                setMessage(e.target.value);
                const el = e.currentTarget;
                el.style.height = 'auto';
                el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
              }}
              onKeyDown={handleKeyDown}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              placeholder="Message"
              maxLength={500}
              className="max-h-[120px] w-full resize-none overflow-auto rounded-2xl border border-neutral-700/50 bg-neutral-800/50 px-4 py-2 text-base text-neutral-100 placeholder:text-neutral-500 focus:outline-none sm:text-sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
