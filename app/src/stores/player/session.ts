import type { Track } from "@/api/types";

import type { PlaylistSource } from '@/stores/recentMusic';

const SESSION_KEY = "mashiro.session";
const KEEP_BEFORE = 20;
const KEEP_TOTAL = 150;

export interface PlayerSession {
  account?: string;
  queue: Track[];
  sourceQueue: Track[];
  playlist?: PlaylistSource | null;
  shuffle: boolean;
  index: number;
  progress: number;
  isWave: boolean;
  stationId: string | null;
  stationSeeds?: string[];
  stationFilters?: string[];
  stationName: string | null;
  waveBatchId: string | null;
  savedAt: number;
}

export function windowAround(
  queue: Track[],
  index: number,
): { queue: Track[]; index: number } {
  if (queue.length <= KEEP_TOTAL) return { queue: queue.slice(), index };
  const from = Math.max(
    0,
    Math.min(index - KEEP_BEFORE, queue.length - KEEP_TOTAL),
  );
  return { queue: queue.slice(from, from + KEEP_TOTAL), index: index - from };
}

export function loadSession(): PlayerSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<PlayerSession>;
    if (!Array.isArray(data.queue) || data.queue.length === 0) return null;
    const index =
      typeof data.index === "number" && data.index >= 0 ? data.index : 0;
    return {
      account: typeof data.account === "string" ? data.account : undefined,
      queue: data.queue,
      sourceQueue: Array.isArray(data.sourceQueue)
        ? data.sourceQueue
        : data.queue,
      playlist: data.playlist && Number.isSafeInteger(data.playlist.kind) && typeof data.playlist.title === 'string'
        ? data.playlist : null,
      shuffle: Boolean(data.shuffle),
      index: Math.min(index, data.queue.length - 1),
      progress: typeof data.progress === "number" ? data.progress : 0,
      isWave: Boolean(data.isWave),
      stationId: data.stationId ?? null,
      stationSeeds: Array.isArray(data.stationSeeds) ? data.stationSeeds.filter(seed => typeof seed === "string") : [],
      stationFilters: Array.isArray(data.stationFilters) ? data.stationFilters.filter(seed => typeof seed === "string") : undefined,
      stationName: data.stationName ?? null,
      waveBatchId: data.waveBatchId ?? null,
      savedAt: typeof data.savedAt === "number" ? data.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export function saveSession(session: PlayerSession): PlayerSession {
  const trimmed = windowAround(session.queue, session.index);
  const retained = new Set(trimmed.queue.map(track => track.id));
  const source = session.shuffle
    ? session.sourceQueue.filter(track => retained.has(track.id))
    : trimmed.queue;
  // A restored shuffled queue must contain the current track when shuffle is disabled.
  const sourceIds = new Set(source.map(track => track.id));
  if (session.shuffle) {
    for (const track of trimmed.queue) {
      if (!sourceIds.has(track.id)) { source.push(track); sourceIds.add(track.id); }
    }
  }
  const payload: PlayerSession = {
    ...session,
    queue: trimmed.queue,
    sourceQueue: source,
    index: trimmed.index,
  };
  try {
    const stored = session.shuffle ? payload : { ...payload, sourceQueue: undefined };
    localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
  } catch {}
  return payload;
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}
