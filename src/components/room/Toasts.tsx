'use client';

import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ToastItem } from '@/hooks/useSyncRoom';

export function Toasts({ toasts }: { toasts: ToastItem[] }) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed left-1/2 top-12 z-[100] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 sm:left-auto sm:right-4 sm:translate-x-0">
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" />
          ) : toast.tone === 'error' ? (
            <XCircle className="h-4 w-4 shrink-0 text-red-400" />
          ) : toast.tone === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-yellow-500" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-neutral-400" />
          );
        return (
          <div
            key={toast.id}
            className="bs-rise-in pointer-events-auto flex items-center gap-2.5 rounded-lg border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-100 shadow-xl"
            role="status"
          >
            {icon}
            <span className="min-w-0 flex-1 break-words">{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}
