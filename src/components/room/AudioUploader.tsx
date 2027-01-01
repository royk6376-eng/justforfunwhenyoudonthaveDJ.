'use client';

import { useRef, useState } from 'react';
import { CloudUpload, Plus } from 'lucide-react';
import { trimFileName } from '@/lib/username';
import type { RoomApi } from './types';

const ACCEPTED_AUDIO =
  'audio/mpeg,audio/mp3,audio/wav,audio/aac,audio/ogg,audio/webm,audio/flac,audio/mp4,audio/x-m4a,.mp3,.wav,.m4a,.aac,.ogg,.webm,.flac';

export function AudioUploaderMinimal({ room }: { room: RoomApi }) {
  const canMutate = room.canControl;
  const isDisabled = !canMutate || room.uploading;
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resetTimer = useRef<number | null>(null);

  const handleFile = async (file: File) => {
    if (isDisabled) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|ogg|flac|webm|opus)$/i.test(file.name)) {
      setFileName(null);
      return;
    }
    setFileName(file.name);
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    await room.uploadAudioFile(file);
    resetTimer.current = window.setTimeout(() => setFileName(null), 3000);
  };

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void handleFile(file);
    event.target.value = '';
  };

  const uploading = room.uploading;
  const title = uploading
    ? 'Uploading...'
    : fileName
      ? trimFileName(fileName)
      : 'Upload audio';

  return (
    <div
      id="drop_zone"
      title={!canMutate ? 'Host-only mode - only the host can upload' : undefined}
      className={`mx-2 overflow-hidden rounded-md border border-neutral-700/50 transition-all ${
        !canMutate ? 'bg-neutral-800/20 opacity-50' : 'bg-neutral-800/30 hover:bg-neutral-800/50'
      } ${isDragging && canMutate ? 'outline-dashed outline-primary-400' : 'outline-none'}`}
      onDragOver={(event) => {
        if (!canMutate) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!canMutate) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDragging(false);
      }}
      onDrop={(event) => {
        if (!canMutate) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDragging(false);
        const file = event.dataTransfer?.files?.[0];
        if (file) void handleFile(file);
      }}
    >
      <label
        htmlFor="audio-upload"
        className={`block w-full ${canMutate && !room.uploading ? 'cursor-pointer' : ''}`}
      >
        <div className="flex items-center gap-3 p-3">
          <div
            className={`flex-shrink-0 rounded-md p-1.5 ${
              !canMutate ? 'bg-neutral-600 text-neutral-400' : 'bg-primary-700 text-white'
            }`}
          >
            {uploading ? <CloudUpload className="h-4 w-4 animate-pulse" /> : <Plus className="h-4 w-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-white">{title}</div>
            {!uploading && (!fileName || !canMutate) && (
              <div className={`truncate text-xs ${!canMutate ? 'text-neutral-500' : 'text-neutral-400'}`}>
                {!canMutate ? 'Must be an admin to upload' : 'Add music to queue'}
              </div>
            )}
            {uploading && room.uploadProgress > 0 ? (
              <div className="truncate text-xs text-neutral-400">{room.uploadProgress}% uploaded</div>
            ) : null}
          </div>
        </div>
      </label>
      <input
        ref={inputRef}
        id="audio-upload"
        type="file"
        accept={ACCEPTED_AUDIO}
        onChange={onInputChange}
        disabled={uploading || !canMutate}
        className="hidden"
      />
    </div>
  );
}
