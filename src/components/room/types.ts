import type { useSyncRoom } from '@/hooks/useSyncRoom';

export type RoomApi = ReturnType<typeof useSyncRoom>;

/** Measurements needed before a device counts as synchronized (initial burst of 8 pings). */
export const SYNC_TARGET_MEASUREMENTS = 16;
export const SYNC_READY_MEASUREMENTS = 8;
