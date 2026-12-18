import { invoke } from "@tauri-apps/api/core";
import type {
  AiArtistResult,
  AiTrackResult,
  AlbumPage,
  Artist,
  ArtistPage,
  FeedbackPayload,
  GeniusArtist,
  GeniusHit,
  GeniusPersonHit,
  LyricSearchHit,
  GeniusSong,
  LrcLyrics,
  Lyrics,
  Playlist,
  PlaylistMembership,
  PresencePayload,
  PresenceStatus,
  Quality,
  Profile,
  SearchResult,
  Station,
  StationInfo,
  Stream,
  Track,
  TrackInfo,
  WaveResponse,
  WheelItem,
  HomeDiscovery,
  MusicClip,
  MusicClipStream,
  ClipAlignment,
} from "./types";

const TOKEN_KEY = "mashiro.token";

const ENV_TOKEN =
  (import.meta.env.VITE_YM_TOKEN as string | undefined)?.trim() || null;

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) || ENV_TOKEN;
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiError";
  }
}

async function call<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (e) {
    throw new ApiError(typeof e === "string" ? e : "Ошибка вызова ядра");
  }
}

export const api = {
  login: (token: string) => call<Profile>("auth_login", { token }),
  me: () => call<Profile>("auth_me"),
  logout: () => call<void>("auth_logout"),

  wave: (opts?: { station?: string; sessionId?: string; filters?: string[]; seeds?: string[]; queue?: string[] }) => {
    const args: Record<string, unknown> = {};
    if (opts?.station) args.station = opts.station;
    if (opts?.filters) args.filters = opts.filters;
    if (opts?.seeds?.length) args.seeds = opts.seeds;
    if (opts?.sessionId) args.session = opts.sessionId;
    if (opts?.queue?.length) args.queue = opts.queue;
    return call<WaveResponse>("get_wave", args);
  },

  wheel: () => call<WheelItem[]>("get_wheel"),
  pinnedWaves: () => call<WheelItem[]>("get_pinned_waves"),
  homeDiscovery: () => call<HomeDiscovery>("get_home_discovery"),
  trackClips: (id: string) => call<MusicClip[]>("get_track_clips", { id }),
  clipStream: (id: string) => call<MusicClipStream>("get_clip_stream", { id }),
  alignMusicClip: (trackId: string, clipId: string) => call<ClipAlignment>('get_clip_alignment', { trackId, clipId }),

  artist: (id: string) => call<ArtistPage>("get_artist", { id }),

  artistTracks: (id: string) => call<Track[]>("get_artist_tracks", { id }),

  aiCheckArtists: (ids: string[]) =>
    call<AiArtistResult[]>("ai_check_artists", { ids }),

  aiCheckTracks: (ids: string[]) =>
    call<AiTrackResult[]>("ai_check_tracks", { ids }),

  album: (id: string) => call<AlbumPage>("get_album", { id }),

  search: (text: string) => call<SearchResult>("search_tracks", { text }),
  searchLyrics: (query: string) => call<LyricSearchHit[]>("search_lyrics", { query }),

  likedTracks: () => call<Track[]>("get_liked_tracks"),

  likedArtists: () => call<Artist[]>("get_liked_artists"),
  likedIds: () => call<string[]>("get_liked_ids"),

  dislikedIds: () => call<string[]>("get_disliked_ids"),

  setLike: (id: string, remove: boolean) =>
    call<boolean>("set_like", { id, remove }),

  setDislike: (id: string, remove: boolean) =>
    call<boolean>("set_dislike", { id, remove }),

  playlistAdd: (kind: number | string, id: string, album: string, at = 0) =>
    call<boolean>("playlist_add_track", { kind: Number(kind), id, album, at }),
  playlistFillFromQueue: (kind: number, tracks: { id: string; albumId: string }[]) =>
    call<void>("playlist_fill_from_queue", { kind, tracks }),

  playlistRemove: (
    kind: number | string,
    id: string,
    album: string,
    at: number,
  ) =>
    call<boolean>("playlist_remove_track", {
      kind: Number(kind),
      id,
      album,
      at,
    }),

  playlistMove: (
    kind: number | string,
    id: string,
    album: string,
    from: number,
    to: number,
  ) =>
    call<boolean>("playlist_move_track", {
      kind: Number(kind),
      id,
      album,
      from,
      to,
    }),

  download: (
    id: string,
    name: string,
    quality: Quality = "lossless",
    dir?: string | null,
  ) => call<string>("download_track", { id, name, quality, dir: dir || null }),

  defaultDownloadDir: () => call<string>("default_download_dir"),

  downloadImage: (url: string, name: string) =>
    call<string>("download_image", { url, name }),

  findLocalTrack: (id: string, dir?: string | null) =>
    call<string | null>("find_local_track", { id, dir: dir || null }),

  removeLocalTrack: (id: string, dir?: string | null) =>
    call<boolean>("remove_local_track", { id, dir: dir || null }),

  downloadsInfo: (dir?: string | null) =>
    call<[number, number]>("downloads_info", { dir: dir || null }),

  stations: () => call<Station[]>("get_stations"),

  stationInfo: (station?: string) =>
    call<StationInfo>("station_info", { station: station || null }),

  setStationSettings: (payload: {
    station: string;
    language?: string | null;
    moodEnergy?: string | null;
    diversity?: string | null;
  }) => call<{ ok: boolean }>("set_station_settings", { payload }),

  sendFeedback: (payload: FeedbackPayload) =>
    call<{ ok: boolean }>("wave_feedback", { payload }),

  searchSuggest: (text: string) => call<string[]>("search_suggest", { text }),

  similarTracks: (id: string) => call<Track[]>("get_similar_tracks", { id }),

  playlistRecommendations: (kind: number | string) =>
    call<Track[]>("playlist_recommendations", { kind: Number(kind) }),

  playlists: () => call<Playlist[]>("get_playlists"),

  playlistCreate: (title: string, isPublic = false) =>
    call<Playlist>("playlist_create", { title, public: isPublic }),

  playlistRename: (kind: number | string, title: string) =>
    call<boolean>("playlist_rename", { kind: Number(kind), title }),

  playlistSetVisibility: (kind: number | string, isPublic: boolean) =>
    call<boolean>("playlist_set_visibility", {
      kind: Number(kind),
      public: isPublic,
    }),

  playlistDelete: (kind: number | string) =>
    call<boolean>("playlist_delete", { kind: Number(kind) }),

  playlistClear: (kind: number | string) =>
    call<number>("playlist_clear", { kind: Number(kind) }),

  playlistTracks: (kind: number | string) =>
    call<Track[]>("get_playlist_tracks", { kind: Number(kind) }),

  playlistMemberships: (kinds: number[]) =>
    call<PlaylistMembership[]>("playlist_memberships", { kinds }),

  track: (id: string) => call<Track>("get_track", { id }),

  trackInfo: (id: string) => call<TrackInfo>("get_track_info", { id }),

  stream: (id: string, quality: Quality = "lossless") =>
    call<Stream>("get_stream", { id, quality }),

  prefetchStream: (url: string) => call<void>("prefetch_stream", { url }),

  setResourceMode: (enabled: boolean, idle: boolean) => call<void>("set_resource_mode", { enabled, idle }),
  clearStreamCache: () => call<void>("clear_stream_cache"),

  lyrics: (id: string) => call<Lyrics>("get_lyrics", { id }),

  updateDiscordPresence: (payload: PresencePayload) =>
    call<void>("update_discord_presence", { payload }),

  clearDiscordPresence: () => call<void>("clear_discord_presence"),

  discordPresenceStatus: () => call<PresenceStatus>("discord_presence_status"),

  reconnectDiscordPresence: (applicationId: string) =>
    call<PresenceStatus>("reconnect_discord_presence", { applicationId }),

  validateDiscordApp: (applicationId: string) =>
    call<string>("validate_discord_app", { applicationId }),


  setTrayTooltip: (text: string) => call<void>("set_tray_tooltip", { text }),

  setCloseToTray: (enabled: boolean) =>
    call<void>("set_close_to_tray", { enabled }),

  hideToTray: () => call<void>("hide_to_tray"),

  showFromTray: () => call<void>("show_from_tray"),

  quitApp: () => call<void>("quit_app"),

  setGlobalHotkeys: (
    bindings: Array<{ action: string; accelerator: string }>,
  ) => call<string[]>("set_global_hotkeys", { bindings }),

  clearGlobalHotkeys: () => call<void>("clear_global_hotkeys"),

  enterMiniPlayer: (width?: number, height?: number, pinned = false) =>
    call<void>("enter_mini_player", {
      width: width ?? null,
      height: height ?? null,
      pinned,
    }),

  resizeMiniPlayer: (width: number, height: number) =>
    call<void>("resize_mini_player", { width, height }),

  dockMiniPlayer: (expanded: boolean, wasDocked: boolean, width: number, height: number) =>
    call<'left' | 'right' | 'moving' | null>('dock_mini_player', { expanded, wasDocked, width, height }),

  exitMiniPlayer: () => call<void>("exit_mini_player"),
  pinMiniPlayer: (pinned: boolean) => call<void>("pin_mini_player", { pinned }),

  exportTextFile: (name: string, content: string, dir?: string | null) =>
    call<string>("export_text_file", { name, content, dir: dir || null }),

  readTextFile: (path: string) => call<string>("read_text_file", { path }),

  openExternal: (url: string) => call<void>("open_external", { url }),

  geniusCheck: (token: string) => call<string>("genius_check", { token }),

  geniusSearch: (token: string, query: string) =>
    call<GeniusHit[]>("genius_search", { token, query }),

  geniusSearchPeople: (token: string, query: string) =>
    call<GeniusPersonHit[]>("genius_search_people", { token, query }),

  geniusSong: (token: string, id: number, force = false) =>
    call<GeniusSong>("genius_song", { token, id, force }),

  geniusLookup: (token: string, title: string, artist: string, force = false) =>
    call<GeniusSong | null>("genius_lookup", { token, title, artist, force }),

  geniusArtist: (token: string, id: number, force = false) =>
    call<GeniusArtist>("genius_artist", { token, id, force }),

  geniusClearCache: () => call<void>("genius_clear_cache"),

  catalogLyrics: (catalog: "kugou" | "qqmusic", title: string, artist: string, durationMs: number | null) =>
    call<Lyrics["lines"]>("catalog_lyrics", { catalog, title, artist, durationMs }),

  neteaseLookup: (title: string, artist: string, durationMs: number | null) =>
    call<Lyrics["lines"]>("netease_lookup", { title, artist, durationMs }),

  lrclibLookup: (args: {
    title: string;
    artist: string;
    album?: string | null;
    duration?: number | null;
    force?: boolean;
  }) => call<LrcLyrics | null>("lrclib_lookup", args),

  lrclibClearCache: () => call<void>("lrclib_clear_cache"),
};
