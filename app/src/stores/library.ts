import { defineStore } from "pinia";
import {readLocalRatings,saveLocalRatings} from '@/lib/localRatings';
import { Notify } from "quasar";
import { api } from "@/api/client";
import type { AlbumPage, Playlist, Track } from "@/api/types";
import { askText } from "@/lib/dialogs";
import { musicTrackId } from "@/lib/musicClips";
import { libraryCacheKeys, readCache, writeCache } from "@/lib/cache";
import { useAuthStore } from "./auth";

export interface LikedAlbum {
  id: string;
  title: string;
  cover_url: string | null;
  year: number | null;
  artists: string;
  track_count: number;
  liked_at: number;
}

interface LibraryState {
  libraryUid: number | null;
  libraryRequest: number;
  changedRatings: Record<string, "liked" | "disliked" | "neutral">;
  likedIds: string[];
  dislikedIds: string[];
  membership: Record<number, string[]>;
  membershipAt: number;
  membershipLoading: boolean;
  likedAlbums: LikedAlbum[];
  playlists: Playlist[];
  queuePlaylistBusy: boolean;
  queuePlaylistDraft: { uid: number; key: string; playlist: Playlist } | null;
  pinned: number[];
  homePinOrder: number[];
  hidden: number[];
  loading: boolean;
}

function ratingId(id: string) { return musicTrackId(id) ?? id; }

const PIN_KEY = "mashiro.pinned";
const HOME_PIN_KEY = "mashiro.homePinnedOrder";
const HIDE_KEY = "mashiro.hiddenPlaylists";
const ALBUM_KEY = "mashiro.likedAlbums";

function readLikedAlbums(): LikedAlbum[] {
  try {
    const raw = localStorage.getItem(ALBUM_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LikedAlbum =>
        Boolean(item) && typeof (item as LikedAlbum).id === "string",
    );
  } catch {
    return [];
  }
}

function readKinds(key: string): number[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((v) => Number(v)).filter((v) => Number.isFinite(v));
  } catch {
    return [];
  }
}

function writeKinds(key: string, kinds: number[]): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(kinds));
    return true;
  } catch {
    return false;
  }
}

function cleanHomePinOrder(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(
    (kind): kind is number =>
      typeof kind === "number" && Number.isSafeInteger(kind) && kind >= 0,
  ))];
}

function readHomePinOrder(): number[] {
  try {
    return cleanHomePinOrder(JSON.parse(localStorage.getItem(HOME_PIN_KEY) || "[]"));
  } catch {
    return [];
  }
}

function notifyError(e: unknown, fallback: string) {
  Notify.create({
    type: "negative",
    message: e instanceof Error ? e.message : fallback,
  });
}

type AccountRequest<T> = { uid: number | null; request: Promise<T> };
const playlistRequests = new WeakMap<object, AccountRequest<Playlist[]>>();
const accountRequests = new WeakMap<object, AccountRequest<void>>();

export const useLibraryStore = defineStore("library", {
  state: (): LibraryState => ({
    libraryUid: null,
    libraryRequest: 0,
    changedRatings: {},
    likedIds: [],
    dislikedIds: [],
    membership: {},
    membershipAt: 0,
    membershipLoading: false,
    likedAlbums: readLikedAlbums(),
    playlists: [],
    queuePlaylistBusy: false,
    queuePlaylistDraft: null,
    pinned: readKinds(PIN_KEY),
    homePinOrder: readHomePinOrder(),
    hidden: readKinds(HIDE_KEY),
    loading: false,
  }),

  getters: {
    liked: (s) => {
      const ids = new Set(s.likedIds);
      return (id: string) => ids.has(ratingId(id));
    },
    disliked: (s) => {
      const ids = new Set(s.dislikedIds);
      return (id: string) => ids.has(ratingId(String(id)));
    },
    inPlaylist: (s) => (kind: number, trackId: string) =>
      (s.membership[Number(kind)] || []).includes(String(trackId)),
    playlistsWithTrack: (s) => (trackId: string) =>
      Object.keys(s.membership)
        .map((key) => Number(key))
        .filter((kind) => (s.membership[kind] || []).includes(String(trackId))),
    albumLiked: (s) => (id: string) =>
      s.likedAlbums.some((album) => album.id === String(id)),
    sortedLikedAlbums: (s) =>
      [...s.likedAlbums].sort((a, b) => (b.liked_at || 0) - (a.liked_at || 0)),
    ownPlaylists: (s) => s.playlists,
    isPinned: (s) => (kind: number | string) => s.pinned.includes(Number(kind)),
    isHidden: (s) => (kind: number | string) => s.hidden.includes(Number(kind)),
    sortedPlaylists: (s) => {
      const rank = (kind: number) => {
        const at = s.pinned.indexOf(Number(kind));
        return at === -1 ? s.pinned.length + 1 : at;
      };
      return [...s.playlists].sort((a, b) => rank(a.kind) - rank(b.kind));
    },
    visiblePlaylists(s): Playlist[] {
      return this.sortedPlaylists.filter(
        (pl: Playlist) => !s.hidden.includes(Number(pl.kind)),
      );
    },
    hiddenPlaylists(s): Playlist[] {
      return this.sortedPlaylists.filter((pl: Playlist) =>
        s.hidden.includes(Number(pl.kind)),
      );
    },
  },

  actions: {
    async requestPlaylists(): Promise<Playlist[]> {
      const uid = useAuthStore().profile?.uid ?? null;
      const pending = playlistRequests.get(this);
      if (pending && pending.uid === uid) return pending.request;
      const request = api.playlists();
      playlistRequests.set(this, { uid, request });
      try {
        return await request;
      } finally {
        if (playlistRequests.get(this)?.request === request) playlistRequests.delete(this);
      }
    },

    async init() {
      const uid = useAuthStore().profile?.uid ?? null;
      const pending = accountRequests.get(this);
      if (pending && pending.uid === uid) return pending.request;
      const request = this.loadAccount(uid);
      accountRequests.set(this, { uid, request });
      try {
        await request;
      } finally {
        if (accountRequests.get(this)?.request === request) accountRequests.delete(this);
      }
    },

    async loadAccount(uid: number | null) {
      const auth = useAuthStore();
      const request = ++this.libraryRequest;
      if (this.libraryUid !== uid) {
        this.libraryUid = uid;
        const saved = uid ? readCache<{ liked: string[]; disliked: string[] }>(`ratings.${uid}`) : null;
        const local = readLocalRatings();
        this.likedIds = [...(Array.isArray(saved?.liked) ? saved.liked : []), ...local.liked];
        this.dislikedIds = [...(Array.isArray(saved?.disliked) ? saved.disliked : []), ...local.disliked];
        this.playlists = uid ? readCache<Playlist[]>(libraryCacheKeys(uid).playlists) ?? [] : [];
        this.membership = {};
        this.membershipAt = 0;
      }
      this.loading = true;
      this.changedRatings = {};
      try {
        const [liked, disliked, playlists] = await Promise.allSettled([
          api.likedIds(), api.dislikedIds(), this.requestPlaylists(),
        ]);
        if (request !== this.libraryRequest || uid !== (auth.profile?.uid ?? null)) return;
        const local = readLocalRatings();
        const merge = (ids: string[], rating: "liked" | "disliked") => {
          const values = new Set(ids.map(id => ratingId(String(id))));
          for (const [id, state] of Object.entries(this.changedRatings)) {
            if (state === rating) values.add(id);
            else values.delete(id);
          }
          return [...values, ...local[rating]];
        };
        if (liked.status === "fulfilled") this.likedIds = merge(liked.value, "liked");
        if (disliked.status === "fulfilled") this.dislikedIds = merge(disliked.value, "disliked");
        if (liked.status === "fulfilled" || disliked.status === "fulfilled") this.cacheRatings();
        if (playlists.status === "fulfilled") {
          this.playlists = playlists.value;
          if (uid) writeCache(libraryCacheKeys(uid).playlists, playlists.value);
        }
      } finally {
        if (request === this.libraryRequest) this.loading = false;
      }
    },

    cacheRatings() {
      if (!this.libraryUid) return;
      writeCache(`ratings.${this.libraryUid}`, {
        liked: this.likedIds.filter(id => !id.startsWith("local:")),
        disliked: this.dislikedIds.filter(id => !id.startsWith("local:")),
      });
    },

    persistLikedAlbums() {
      try {
        localStorage.setItem(ALBUM_KEY, JSON.stringify(this.likedAlbums));
        return true;
      } catch {
        Notify.create({
          type: "negative",
          message: "Не удалось сохранить любимые альбомы",
        });
        return false;
      }
    },

    toggleAlbumLike(album: AlbumPage) {
      const id = String(album.id);
      const already = this.likedAlbums.some((item) => item.id === id);
      if (already) {
        this.likedAlbums = this.likedAlbums.filter((item) => item.id !== id);
      } else {
        const entry: LikedAlbum = {
          id,
          title: album.title,
          cover_url: album.cover_url,
          year: album.year,
          artists: album.artists.map((artist) => artist.name).join(", "),
          track_count: album.tracks.length,
          liked_at: Date.now(),
        };
        this.likedAlbums = [entry, ...this.likedAlbums];
      }
      this.persistLikedAlbums();
      Notify.create({
        message: already
          ? "Убрал альбом из коллекции"
          : "Альбом добавлен в коллекцию",
      });
      return !already;
    },

    removeAlbumLike(id: string) {
      this.likedAlbums = this.likedAlbums.filter(
        (item) => item.id !== String(id),
      );
      this.persistLikedAlbums();
    },

    togglePin(kind: number | string) {
      const id = Number(kind);
      if (this.pinned.includes(id)) {
        this.pinned = this.pinned.filter((v) => v !== id);
        this.forgetHomePinOrder(id);
      } else this.pinned = [...this.pinned, id];
      if (!writeKinds(PIN_KEY, this.pinned)) {
        Notify.create({
          type: "negative",
          message: "Не удалось сохранить закреплённые",
        });
        return;
      }
      Notify.create({
        message: this.pinned.includes(id)
          ? "Закрепил плейлист"
          : "Открепил плейлист",
      });
    },

    setHomePinOrder(kinds: readonly number[]): boolean {
      const allowed = new Set(this.pinned.filter((kind) => !this.hidden.includes(kind)));
      const next = cleanHomePinOrder([...kinds, ...this.homePinOrder, ...this.pinned])
        .filter((kind) => allowed.has(kind));
      if (next.length === this.homePinOrder.length &&
          next.every((kind, index) => kind === this.homePinOrder[index])) return true;
      if (!writeKinds(HOME_PIN_KEY, next)) {
        Notify.create({ type: "negative", message: "Не удалось сохранить порядок плейлистов" });
        return false;
      }
      this.homePinOrder = next;
      return true;
    },

    forgetHomePinOrder(kind: number) {
      if (!this.homePinOrder.includes(kind)) return;
      this.homePinOrder = this.homePinOrder.filter((item) => item !== kind);
      writeKinds(HOME_PIN_KEY, this.homePinOrder);
    },

    toggleHidden(kind: number | string) {
      const id = Number(kind);
      const wasHidden = this.hidden.includes(id);
      this.hidden = wasHidden
        ? this.hidden.filter((v) => v !== id)
        : [...this.hidden, id];

      if (!wasHidden && this.pinned.includes(id)) {
        this.pinned = this.pinned.filter((v) => v !== id);
        writeKinds(PIN_KEY, this.pinned);
      }
      if (!wasHidden) this.forgetHomePinOrder(id);

      if (!writeKinds(HIDE_KEY, this.hidden)) {
        Notify.create({
          type: "negative",
          message: "Не удалось сохранить скрытые плейлисты",
        });
        return;
      }

      Notify.create({
        message: wasHidden ? "Вернул плейлист в коллекцию" : "Спрятал плейлист",
      });
    },

    async refreshPlaylists() {
      const auth = useAuthStore();
      const uid = auth.profile?.uid;
      const data = await this.requestPlaylists().catch(() => null);
      if (!data || uid !== auth.profile?.uid) return;
      this.playlists = data;
      if (uid) writeCache(libraryCacheKeys(uid).playlists, data);
    },

    async createPlaylist(title: string, isPublic = false) {
      try {
        const created = await api.playlistCreate(title, isPublic);
        this.playlists = [created, ...this.playlists];
        Notify.create({ message: `Создал «${created.title}»` });
        return created;
      } catch (e) {
        notifyError(e, "Не удалось создать плейлист");
        return null;
      }
    },

    async saveQueueAsPlaylist(queue: Track[], currentTitle?: string) {
      if (this.queuePlaylistBusy) return;
      const tracks = queue.flatMap(track => {
        const id = musicTrackId(track.id);
        if (!id) return [];
        const album = track.album_id || track.id.split(":")[1];
        const albumId = album && musicTrackId(album) === album ? album : id;
        return [{ id, albumId }];
      });
      if (!tracks.length) return;
      const skipped = queue.length - tracks.length;
      const auth = useAuthStore();
      const uid = auth.profile?.uid;
      this.queuePlaylistBusy = true;
      let playlist: Playlist | undefined;
      try {
        const title = await askText({
          title: "Сохранить очередь",
          value: currentTitle ? `Очередь · ${currentTitle}` : "Очередь",
          placeholder: "Название плейлиста",
          okLabel: "Создать плейлист",
          message: skipped
            ? `В Яндекс Музыку попадут ${tracks.length} из ${queue.length} треков. Остальные треки останутся в очереди.`
            : "Текущий порядок треков сохранится в личном плейлисте Яндекс Музыки.",
        });
        if (!title || auth.profile?.uid !== uid) return;
        const key = JSON.stringify([title, tracks]);
        const draft = this.queuePlaylistDraft;
        if (uid != null && draft?.uid === uid && draft.key === key) {
          playlist = draft.playlist;
        } else {
          playlist = await api.playlistCreate(title, false);
          if (auth.profile?.uid !== uid) return;
          if (uid != null) this.queuePlaylistDraft = { uid, key, playlist };
        }
        const { kind } = playlist;
        await api.playlistFillFromQueue(kind, tracks);
        if (auth.profile?.uid !== uid) return;
        this.queuePlaylistDraft = null;
        this.playlists = [
          { ...playlist, track_count: tracks.length },
          ...this.playlists.filter(item => item.kind !== kind),
        ];
        this.membership[kind] = [...new Set(tracks.map(track => track.id))];
        Notify.create({ type: "positive", message: `Очередь сохранена в «${playlist.title}»` });
      } catch (error) {
        if (auth.profile?.uid !== uid) return;
        if (playlist) {
          Notify.create({
            type: "negative",
            message: `Не удалось сохранить треки в «${playlist.title}». Повтори с тем же названием.`,
            caption: error instanceof Error ? error.message : undefined,
          });
        } else {
          notifyError(error, "Не удалось создать плейлист");
        }
      } finally {
        this.queuePlaylistBusy = false;
      }
    },

    async renamePlaylist(kind: number, title: string) {
      try {
        await api.playlistRename(kind, title);
        const target = this.playlists.find((p) => p.kind === kind);
        if (target) target.title = title.trim();
        Notify.create({ message: "Переименовал плейлист" });
        return true;
      } catch (e) {
        notifyError(e, "Не удалось переименовать");
        return false;
      }
    },

    async setPlaylistPublic(kind: number, isPublic: boolean) {
      try {
        await api.playlistSetVisibility(kind, isPublic);
        Notify.create({
          message: isPublic
            ? "Плейлист теперь публичный"
            : "Плейлист теперь личный",
        });
        return true;
      } catch (e) {
        notifyError(e, "Не удалось изменить доступ");
        return false;
      }
    },

    async deletePlaylist(kind: number) {
      try {
        await api.playlistDelete(kind);
        this.playlists = this.playlists.filter((p) => p.kind !== kind);
        this.pinned = this.pinned.filter((v) => v !== Number(kind));
        this.hidden = this.hidden.filter((v) => v !== Number(kind));
        this.forgetHomePinOrder(Number(kind));
        writeKinds(PIN_KEY, this.pinned);
        writeKinds(HIDE_KEY, this.hidden);
        Notify.create({ message: "Удалил плейлист" });
        return true;
      } catch (e) {
        notifyError(e, "Не удалось удалить плейлист");
        return false;
      }
    },

    async clearPlaylist(kind: number) {
      try {
        const removed = await api.playlistClear(kind);
        const target = this.playlists.find((p) => p.kind === kind);
        if (target) target.track_count = 0;
        Notify.create({
          message: removed ? `Убрал треков: ${removed}` : "Плейлист и так пуст",
        });
        return true;
      } catch (e) {
        notifyError(e, "Не удалось очистить плейлист");
        return false;
      }
    },

    async toggleLike(track: Track) {
      if(track.id.startsWith('local:')) {
        const liked=this.likedIds.includes(track.id)?this.likedIds.filter(id=>id!==track.id):[track.id,...this.likedIds];
        const disliked=this.dislikedIds.filter(id=>id!==track.id);
        if(saveLocalRatings(liked,disliked)){this.likedIds=liked;this.dislikedIds=disliked;}else Notify.create({message:'Не удалось сохранить оценку'});
        return;
      }
      const trackId = ratingId(track.id);
      const uid = useAuthStore().profile?.uid;
      const isLiked = this.likedIds.includes(trackId);
      try {
        await api.setLike(trackId, isLiked);
        if (uid !== useAuthStore().profile?.uid) return;
        if (this.loading) this.changedRatings[trackId] = isLiked ? "neutral" : "liked";
        this.dislikedIds = this.dislikedIds.filter(id => id !== trackId);
        if (isLiked)
          this.likedIds = this.likedIds.filter((id) => id !== trackId);
        else this.likedIds = [trackId, ...this.likedIds.filter(id => id !== trackId)];
        this.cacheRatings();
        Notify.create({
          message: isLiked
            ? "Убрал из «Мне нравится»"
            : "Добавил в «Мне нравится»",
        });
      } catch (e) {
        notifyError(e, "Не удалось изменить оценку");
      }
    },

    async dislike(track: Track) {
      if(track.id.startsWith('local:')) {
        const disliked=this.dislikedIds.includes(track.id)?this.dislikedIds.filter(id=>id!==track.id):[...this.dislikedIds,track.id];
        const liked=this.likedIds.filter(id=>id!==track.id);
        if(saveLocalRatings(liked,disliked)){this.likedIds=liked;this.dislikedIds=disliked;}else Notify.create({message:'Не удалось сохранить оценку'});
        return;
      }
      const trackId = ratingId(track.id);
      const uid = useAuthStore().profile?.uid;
      const already = this.dislikedIds.includes(trackId);
      try {
        await api.setDislike(trackId, already);
        if (uid !== useAuthStore().profile?.uid) return;
        if (this.loading) this.changedRatings[trackId] = already ? "neutral" : "disliked";
        this.likedIds = this.likedIds.filter((id) => id !== trackId);
        this.dislikedIds = already
          ? this.dislikedIds.filter((id) => id !== trackId)
          : [...this.dislikedIds.filter(id => id !== trackId), trackId];
        this.cacheRatings();
        Notify.create({
          message: already ? "Снял «Не нравится»" : "Отметил «Не нравится»",
        });
      } catch (e) {
        notifyError(e, "Не удалось отметить трек");
      }
    },

    async loadMembership(force = false) {
      if (this.membershipLoading) return;
      const fresh = Date.now() - this.membershipAt < 60_000;
      if (!force && fresh && Object.keys(this.membership).length) return;
      const kinds = this.playlists.map((item) => Number(item.kind));
      if (!kinds.length) return;
      this.membershipLoading = true;
      try {
        const rows = await api.playlistMemberships(kinds);
        const next: Record<number, string[]> = {};
        for (const row of rows) {
          next[Number(row.kind)] = row.track_ids.map((id) => String(id));
        }
        this.membership = next;
        this.membershipAt = Date.now();
      } catch {
      } finally {
        this.membershipLoading = false;
      }
    },

    markInPlaylist(kind: number, trackId: string, present: boolean) {
      const key = Number(kind);
      const ids = this.membership[key] || [];
      if (present) {
        if (!ids.includes(String(trackId))) {
          this.membership = {
            ...this.membership,
            [key]: [...ids, String(trackId)],
          };
        }
        return;
      }
      this.membership = {
        ...this.membership,
        [key]: ids.filter((id) => id !== String(trackId)),
      };
    },

    async togglePlaylistTrack(kind: number, track: Track) {
      const ids = this.membership[Number(kind)] || [];
      const at = ids.indexOf(String(track.id));
      if (at === -1) {
        const ok = await this.addToPlaylist(kind, track);
        if (ok) this.markInPlaylist(kind, track.id, true);
        return ok;
      }
      const ok = await this.removeFromPlaylist(kind, track, at);
      if (ok) this.markInPlaylist(kind, track.id, false);
      return ok;
    },

    async addToPlaylist(kind: number, track: Track, silent = false) {
      try {
        await api.playlistAdd(kind, track.id, track.album_id || track.id, 0);
        const target = this.playlists.find((p) => p.kind === kind);
        if (target) target.track_count += 1;
        this.markInPlaylist(kind, track.id, true);
        if (!silent) Notify.create({ message: "Добавил в плейлист" });
        return true;
      } catch (e) {
        if (!silent) notifyError(e, "Не удалось добавить в плейлист");
        return false;
      }
    },

    async addTracksToPlaylist(kind: number, tracks: Track[]) {
      let added = 0;
      for (const track of tracks) {
        if (await this.addToPlaylist(kind, track, true)) added += 1;
      }
      const target = this.playlists.find((p) => p.kind === kind);
      Notify.create({
        type: added ? "positive" : "negative",
        message: added
          ? `Добавил ${added} из ${tracks.length} в «${target?.title ?? "плейлист"}»`
          : "Не удалось добавить треки",
      });
      return added;
    },

    async removeFromPlaylist(kind: number, track: Track, at: number) {
      try {
        await api.playlistRemove(
          kind,
          track.id,
          track.album_id || track.id,
          at,
        );
        const target = this.playlists.find((p) => p.kind === kind);
        if (target && target.track_count > 0) target.track_count -= 1;
        Notify.create({ message: "Убрал из плейлиста" });
        return true;
      } catch (e) {
        notifyError(e, "Не удалось убрать трек");
        return false;
      }
    },

    async moveInPlaylist(kind: number, track: Track, from: number, to: number) {
      try {
        await api.playlistMove(
          kind,
          track.id,
          track.album_id || track.id,
          from,
          to,
        );
        return true;
      } catch (e) {
        notifyError(e, "Не удалось переместить трек");
        return false;
      }
    },
  },
});
