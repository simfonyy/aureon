import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import type { PlayerSession } from './player/session';
import type { Playlist, Track } from '@/api/types';
import { readCache, writeCache } from '@/lib/cache';
import { useAuthStore } from './auth';

export type PlaylistSource = Pick<Playlist, 'kind' | 'title' | 'cover_url'>;
export interface RecentMusic {
  kind: 'album' | 'playlist' | 'wave' | 'track';
  session?: PlayerSession;
  id: string;
  title: string;
  cover: string | null;
}

export const useRecentMusicStore = defineStore('recentMusic', () => {
  const auth = useAuthStore();
  const key = computed(() => auth.profile?.uid ? 'home.recent.' + auth.profile.uid : '');
  const items = ref<RecentMusic[]>([]);

  let lastQueue = '';
  watch(key, value => {
    lastQueue = '';
    const data = value ? readCache<RecentMusic[]>(value) : null;
    const position = value ? readCache<{ kind: string; id: string; trackId: string; progress: number }>(value + '.position') : null;
    items.value = Array.isArray(data) ? data.filter(row => {
      if (!row || typeof row.id !== 'string' || typeof row.title !== 'string') return false;
      if (!row.session) return ['album', 'playlist'].includes(row.kind) && /^\d+$/.test(row.id);
      return ['album', 'playlist', 'wave', 'track'].includes(row.kind)
        && (!row.session.account || row.session.account === value)
        && Array.isArray(row.session.queue) && Array.isArray(row.session.sourceQueue)
        && Number.isInteger(row.session.index) && Boolean(row.session.queue[row.session.index]?.id)
        && Number.isFinite(row.session.progress);
    }).slice(0, 3) : [];
    const latest = items.value[0];
    if (latest?.session && position && latest.kind === position.kind && latest.id === position.id &&
        latest.session.queue[latest.session.index]?.id === position.trackId && Number.isFinite(position.progress)) {
      latest.session.progress = position.progress;
    }
  }, { immediate: true, flush: 'sync' });

  function record(track: Track, session: PlayerSession) {
    const playlist = session.playlist;
    if (!key.value) return;
    let item: RecentMusic;
    if (session.isWave) {
      item = { kind: 'wave', id: session.stationId || 'user:onyourwave', title: session.stationName || 'Моя волна', cover: track.cover_url };
    } else if (playlist) {
      item = { kind: 'playlist', id: String(playlist.kind), title: playlist.title, cover: playlist.cover_url };
    } else if (track.album_id && track.album_title && /^\d+$/.test(track.album_id) && session.queue.every(song => song.album_id === track.album_id)) {
      item = { kind: 'album', id: track.album_id, title: track.album_title, cover: track.cover_url };
    } else {
      item = { kind: 'track', id: track.id, title: track.title, cover: track.cover_url };
    }
    const latest = items.value[0];
    const signature = JSON.stringify([session.index, session.shuffle, session.stationSeeds, session.stationFilters,
      session.queue.map(song => song.id), session.shuffle && session.sourceQueue.map(song => song.id)]);
    if (latest?.session && latest.kind === item.kind && latest.id === item.id && signature === lastQueue) {
      latest.session.progress = session.progress;
      writeCache(key.value + '.position', { kind: item.kind, id: item.id, trackId: track.id, progress: session.progress });
      return;
    }
    lastQueue = signature;
    writeCache(key.value + '.position', null);
    item.session = session;
    items.value = [item, ...items.value.filter(row => row.kind !== item.kind || row.id !== item.id)].slice(0, 3);
    writeCache(key.value, items.value);
  }

  return { items, record, accountKey: key };
});
