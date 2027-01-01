'use client';

import { useEffect, useState } from 'react';
import QRCodeLib from 'qrcode';
import { Check, Copy, Link, QrCode } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

const IS_SECURE_CONTEXT = typeof window !== 'undefined' && window.isSecureContext;

export function RoomQRCode({ roomCode }: { roomCode: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [roomUrl, setRoomUrl] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('admin');
    setRoomUrl(url.toString());
  }, [open]);

  useEffect(() => {
    if (!open || !roomUrl) return;
    let cancelled = false;
    QRCodeLib.toDataURL(
      roomUrl,
      {
        margin: 0,
        color: { dark: '#ffffff', light: '#00000000' },
        errorCorrectionLevel: 'M',
        scale: 40,
      },
      (err, url) => {
        if (!err && !cancelled) setQrDataUrl(url);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [open, roomUrl]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopied(true);
    } catch {
      // Insecure context — clipboard API unavailable
    }
  };

  const host = typeof window !== 'undefined' ? window.location.host : 'beatsync.gg';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Show room QR code"
        className="flex cursor-pointer items-center gap-1 rounded-sm text-neutral-400 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-900"
      >
        <QrCode size={16} />
        <span className="text-sm font-medium">QR</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={
          <>
            <QrCode size={18} className="text-neutral-400" />
            <span>Share Beatsync Room</span>
          </>
        }
      >
        <div className="bs-fade-in flex flex-col items-center space-y-6 pb-6 pt-4">
          <div className="w-full space-y-2 text-center">
            <div className="text-3xl font-semibold text-white">{host}</div>
            <div className="inline-block rounded-lg border border-neutral-700/50 bg-neutral-800/50 px-8 py-2 text-3xl font-bold text-white">
              {roomCode}
            </div>
          </div>

          <div className="relative w-full">
            <div className="mb-2 text-center text-xs text-neutral-400">OR SCAN</div>
            <div className="mx-auto w-full max-w-[22rem] lg:px-8">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- data URL generated locally
                <img src={qrDataUrl} alt="Room QR Code" className="h-auto w-full" />
              ) : (
                <div className="aspect-square w-full" />
              )}
            </div>
          </div>

          {IS_SECURE_CONTEXT ? (
            <button
              type="button"
              onClick={handleCopyUrl}
              className="group flex w-full items-center justify-between rounded-lg border border-neutral-700/50 bg-neutral-800/50 px-4 py-3 transition-all duration-200 hover:bg-neutral-800/70"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="text-neutral-400">
                  <Link size={16} />
                </div>
                <div className="flex min-w-0 flex-col items-start">
                  <span className="text-xs uppercase tracking-wide text-neutral-500">Full URL</span>
                  <span className="max-w-[50vw] truncate font-mono text-sm text-white">{roomUrl}</span>
                </div>
              </div>
              <div className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                {copied ? (
                  <Check size={16} className="text-green-500" />
                ) : (
                  <Copy size={16} className="text-neutral-400 transition-colors group-hover:text-white" />
                )}
              </div>
            </button>
          ) : (
            <div className="w-full rounded-lg border border-neutral-700/50 bg-neutral-800/50 px-4 py-3">
              <div className="flex items-center gap-3">
                <Link size={16} className="shrink-0 text-neutral-400" />
                <span className="select-all break-all font-mono text-sm text-white">{roomUrl}</span>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
