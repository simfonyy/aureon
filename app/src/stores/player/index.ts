import { defineStore } from "pinia";
import {isLibraryTrack,localTrackSource,localTrackLyrics} from '@/lib/libraryTools/playback';
import { toRaw, watch } from "vue";
import { bindMediaSession } from "@/lib/mediaSession";
import { Notify } from "quasar";
import { api } from "@/api/client";
import type { Lyrics, Quality, RepeatMode, Track, WaveResponse } from "@/api/types";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  audio,
  primeAudio,
  setAudioEconomy,
  usePrimedAudio,
  cancelFade,
  currentLevel,
  ensureAnalyser,
  fadeIn,
  fadeOut,
  fadeTo,
  isCurrentToken,
  nextSourceToken,
  resumeAudioContext,
  safePlay,
  resumeOnGesture,
} from "@/lib/audio";
import { readCache, releaseMemoryCache, writeCache } from "@/lib/cache";
import type { LyricsOrigin } from "@/lib/lyricsSource";
import { hasText, loadTrackLyrics } from "@/lib/lyricsSource";
import { proxyStream } from "@/lib/stream";
import { phoneLayout } from '@/lib/phoneLayout';
import { playDiagnostic, withDeadline } from '@/lib/playFlow';
import {
  censorUrl,
  ensureCensorList,
  prefersOriginal,
  setPrefersOriginal,
} from "@/lib/censor";
import { overrideUrl } from "@/lib/censorOverrides";
import { createLogger, logQuality } from "@/lib/log";
import { useEqualizerStore } from "@/stores/equalizer";
import { useLibraryStore } from "@/stores/library";
import { useSleepStore } from "@/stores/sleep";
import { useStatsStore } from "@/stores/stats";
import { useTogetherStore } from "@/stores/together/index";
import type { LyricsSource } from "@/stores/ui/defaults";
import { DEFAULT_DISCORD_CLIENT_ID, useUiStore } from "@/stores/ui/index";
import { artistNames } from "@/lib/format";
import { setTrayTooltip } from "@/lib/tray";
import { resetPresenceSignature, syncDiscordPresence } from "./presence";
import { loadSession, saveSession, type PlayerSession } from "./session";
import type { PlaybackSettings } from "./settings";
import { loadPlaybackSettings, savePlaybackSettings } from "./settings";

import { useRecentMusicStore, type PlaylistSource } from '@/stores/recentMusic';

const DEFAULT_STATION = "user:onyourwave";
const SEEN_LIMIT = 600;
const WAVE_HISTORY_KEY = "wave.history.v1";
const WAVE_HISTORY_LIMIT = 500;
const PREFETCH_LIMIT = 4;

const log = createLogger("player");

interface PrefetchEntry {
  url: string;
  codec: string | null;
  bitrate: number | null;
  local: boolean;
  censored: boolean;
  source: string;
}

const prefetched = new Map<string, PrefetchEntry>();

function dedupeTracks(tracks: Track[], known?: Set<string>): Track[] {
  const seen = known ?? new Set<string>();
  const out: Track[] = [];
  for (const track of tracks) {
    if (!track?.id || seen.has(track.id)) continue;
    seen.add(track.id);
    out.push(track);
  }
  return out;
}

function rememberPrefetch(id: string, entry: PrefetchEntry): void {
  prefetched.delete(id);
  prefetched.set(id, entry);
  while (prefetched.size > PREFETCH_LIMIT) {
    const oldest = prefetched.keys().next().value;
    if (oldest === undefined) break;
    prefetched.delete(oldest);
  }
}

interface PlayerState {
  queue: Track[];
  sourceQueue: Track[];
  playlistSource: PlaylistSource | null;
  index: number;
  current: Track | null;
  isPlaying: boolean;
  progress: number;
  duration: number;
  volume: number;
  muted: boolean;
  quality: Quality;
  playbackRate: number;
  repeat: RepeatMode;
  shuffle: boolean;
  currentCodec: string | null;
  currentBitrate: number | null;
  currentSource: string | null;
  playingLocal: boolean;
  censorReplaced: boolean;
  censorAvailable: boolean;
  loading: boolean;
  playbackWanted: boolean;
  pendingStation: string | null;
  waveBatchId: string | null;
  waveSessionId: string | null;
  isWave: boolean;
  stationId: string | null;
  stationSeeds: string[];
  stationFilters?: string[];
  stationName: string | null;
  fetchingMore: boolean;
  seenIds: string[];
  lyrics: Lyrics | null;
  lyricsLoading: boolean;
  lyricsError: string | null;
  lyricsOrigin: LyricsOrigin | null;
  lyricsPick: LyricsSource | null;
  showLyrics: boolean;
  lyricsFullscreen: boolean;
  fullscreen: boolean;
  waveError: string | null;
  presenceError: string | null;
  presenceConnected: boolean;
  presenceReconnecting: boolean;
  presenceUser: string | null;
  pendingResume: boolean;
}

let presenceTimer: number | null = null;
let lastSessionSave = 0;
let lastProgress = 0;
let quietSince = 0;
let skipGuard = 0;
let lyricsRequest = 0;

let clearPendingSeek: (() => void) | null = null;
let pendingSeek: { token: number; trackId: string; seconds: number } | null = null;
let retryPendingSeek: (() => void) | null = null;
let playbackAccount = "";
let currentLoadToken = 0;
let attachedSourceToken = 0;
let lastSeekAt = -Infinity;
let seekCommit: ReturnType<typeof setTimeout> | null = null;

function resetSeekBurst() {
  if (seekCommit !== null) clearTimeout(seekCommit);
  seekCommit = null;
  lastSeekAt = -Infinity;
}

let fadingTrack = 0;
let stallTimer: number | null = null;
let stallAt = 0;
let stallSince = 0;
let recoverStep = 0;
let lastRecover = 0;
let radioStarted = false;
let waveRequest = 0;
let playbackChoice = 0;
let pendingExtension: { request: number; promise: Promise<number> } | null = null;

function cancelPendingAudioSeek() {
  clearPendingSeek?.();
  clearPendingSeek = null;
  retryPendingSeek = null;
  pendingSeek = null;
}

// Keep the latest requested position until this source can accept it. Setting
// currentTime before metadata is available can throw or silently do nothing.
function requestAudioSeek(player: PlayerState, seconds: number, token: number, defer = false) {
  cancelPendingAudioSeek();
  if (!player.current) return;
  const requested = { token, trackId: player.current.id, seconds };
  pendingSeek = requested;
  const retry = () => {
    if (pendingSeek !== requested) return;
    if (!isCurrentToken(token) || player.current?.id !== requested.trackId) {
      cancelPendingAudioSeek();
      return;
    }
    if (attachedSourceToken !== token || !audio.getAttribute('src') || audio.readyState === 0) return;
    const duration = audio.duration;
    const target = Number.isFinite(duration) && duration > 0 ? Math.min(requested.seconds, duration) : requested.seconds;
    try { audio.currentTime = target; }
    catch { return; }
    if (Math.abs(audio.currentTime - target) > 0.25) return;
    player.progress = target;
    lastProgress = target;
    stallAt = target;
    stallSince = 0;
    cancelPendingAudioSeek();
  };
  const apply = () => {
    if (pendingSeek !== requested) return;
    retry();
    if (pendingSeek !== requested) return;
    const events = ['loadedmetadata', 'loadeddata', 'durationchange', 'canplay', 'progress'];
    for (const event of events) audio.addEventListener(event, retry);
    clearPendingSeek = () => {
      for (const event of events) audio.removeEventListener(event, retry);
    };
    retryPendingSeek = retry;
  };
  if (defer && attachedSourceToken === token && audio.readyState > 0) {
    const timer = setTimeout(apply, 125);
    clearPendingSeek = () => clearTimeout(timer);
  } else {
    apply();
  }
}

export const usePlayerStore = defineStore("player", {
  state: (): PlayerState => {
    const s = loadPlaybackSettings();
    return {
      queue: [],
      sourceQueue: [],
      playlistSource: null,
      index: -1,
      current: null,
      isPlaying: false,
      progress: 0,
      duration: 0,
      volume: s.volume,
      muted: s.muted,
      quality: s.quality,
      playbackRate: s.playbackRate,
      repeat: s.repeat,
      shuffle: false,
      currentCodec: null,
      currentBitrate: null,
      currentSource: null,
      playingLocal: false,
      censorReplaced: false,
      censorAvailable: false,
      loading: false,
      playbackWanted: false,
      pendingStation: null,
      waveBatchId: null,
      waveSessionId: null,
      isWave: false,
      stationId: null,
      stationSeeds: [],
      stationFilters: undefined,
      stationName: null,
      fetchingMore: false,
      seenIds: [],
      lyrics: null,
      lyricsLoading: false,
      lyricsError: null,
      lyricsOrigin: null,
      lyricsPick: null,
      showLyrics: false,
      lyricsFullscreen: false,
      fullscreen: false,
      waveError: null,
      presenceError: null,
      presenceConnected: false,
      presenceReconnecting: false,
      presenceUser: null,
      pendingResume: false,
    };
  },

  getters: {
    playRequested: (s) => s.loading ? s.playbackWanted : s.isPlaying,
    hasNext: (s) => {
      if (s.index < s.queue.length - 1 || s.repeat === "all") return true;
      if (!s.queue.length) return false;
      const ui = useUiStore().settings;
      return ui.repeatPlaylistAlways || ui.autoWaveOnQueueEnd;
    },
    hasPrev: (s) => s.index > 0,
    waveActive: (s) => s.isWave && Boolean(s.current),
    qualityLabel: (s) => {
      if (!s.currentCodec) return "";
      const codec = s.currentCodec.toUpperCase();
      return s.currentBitrate ? `${codec} ${s.currentBitrate} kbps` : codec;
    },
    activeLine: (s) => {
      const lines = s.lyrics?.lines || [];
      if (!s.lyrics?.synced || !lines.length) return -1;
      const ms = s.progress * 1000;
      let found = -1;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line && line.time_ms <= ms + 150) found = i;
        else break;
      }
      return found;
    },
  },

  actions: {
    persist() {
      const payload: PlaybackSettings = {
        volume: this.volume,
        quality: this.quality,
        playbackRate: this.playbackRate,
        repeat: this.repeat,
        muted: this.muted,
      };
      savePlaybackSettings(payload);
    },

    bind() {
      bindMediaSession(this);
      watch(() => useUiStore().settings.economyMode, setAudioEconomy, { immediate: true });
      watch(() => useUiStore().settings.skipAiTracks, enabled => {
        if (enabled && this.current) void this.loadCurrent({ startAt: this.progress, autoplay: this.isPlaying });
      });
      if (useUiStore().settings.censorBypass) void ensureCensorList();
      audio.volume = this.muted ? 0 : this.volume;
      audio.playbackRate = this.playbackRate;
      if (useUiStore().settings.trimSilence) ensureAnalyser();
      audio.ontimeupdate = () => {
        if (!attachedSourceToken || attachedSourceToken !== currentLoadToken) return;
        retryPendingSeek?.();
        // A timeupdate from the empty/old media must not undo a user seek made
        // while its replacement source is still being resolved.
        if (pendingSeek?.trackId === this.current?.id) return;
        const previous = lastProgress;
        this.progress = audio.currentTime;
        this.duration = audio.duration || 0;
        lastProgress = this.progress;

        const delta = this.progress - previous;
        if (delta > 0 && delta < 6 && !audio.paused) {
          useStatsStore().tick(delta);
        }

        const settings = useUiStore().settings;
        const remaining = (this.duration - this.progress) / (audio.playbackRate || 1);
        const fadeSeconds = Math.min(settings.crossfadeSeconds, 1.2);
        if (settings.crossfadeEnabled && remaining > 0 && remaining <= fadeSeconds
            && this.queue[this.index + 1] && this.repeat !== "one" && !audio.paused && fadingTrack !== currentLoadToken) {
          fadingTrack = currentLoadToken;
          void fadeOut(remaining * 1000);
        }
        if (settings.trimSilence && this.duration > 30 && !audio.paused) {
          const left = this.duration - this.progress;
          if (left > 1.5 && left < 25) {
            if (currentLevel() < 0.004) {
              if (quietSince === 0) quietSince = Date.now();
              else if (Date.now() - quietSince > 1100) {
                quietSince = 0;
                if (!useTogetherStore().isGuest) void this.next(true);
              }
            } else {
              quietSince = 0;
            }
          } else {
            quietSince = 0;
          }
        }

        const now = Date.now();
        if (seekCommit === null && now - lastSessionSave > 5000) {
          lastSessionSave = now;
          this.persistSession();
        }
      };
      audio.onended = () => {
        if (pendingSeek || attachedSourceToken !== currentLoadToken || !audio.ended) return;
        const sleep = useSleepStore();
        if (sleep.onTrackEnded() || sleep.firing) return;
        if (useTogetherStore().isGuest) return;
        void this.next(true);
      };
      audio.onplay = () => {
        if (audio.paused || attachedSourceToken !== currentLoadToken) return;
        this.isPlaying = true;
        resumeAudioContext();
        void this.syncPresence();
        void this.syncTray();
      };
      audio.onpause = () => {
        if (!audio.paused || attachedSourceToken !== currentLoadToken) return;
        if (fadingTrack === currentLoadToken) {
          cancelFade(this.muted ? 0 : this.volume);
          fadingTrack = 0;
        }
        this.isPlaying = false;
        void this.syncPresence();
        this.persistSession();
        void this.syncTray();
      };
      audio.onplaying = () => {
        if (audio.paused || attachedSourceToken !== currentLoadToken) return;
        if (!this.loading && seekCommit === null && Date.now() - lastSessionSave > 1000) this.persistSession();
        stallAt = audio.currentTime;
        stallSince = 0;
        recoverStep = 0;
      };
      audio.onerror = () => {
        if (!this.current || this.loading) return;
        log.warn("audio error", audio.error?.code ?? null);
        void this.recoverPlayback(audio.currentTime, true);
      };

      useEqualizerStore().apply();

      if (!phoneLayout && presenceTimer === null) {
        presenceTimer = window.setInterval(() => {
          void this.syncPresence();
        }, 15000);
      }


      if (stallTimer === null) {
        stallTimer = window.setInterval(() => {
          this.watchStall();
        }, 2000);
      }
    },

    async syncPresence(force = false) {
      if (phoneLayout) return null;
      const error = await syncDiscordPresence(
        {
          track: this.current,
          isPlaying: this.isPlaying,
          progress: this.progress,
          duration: this.duration,
          playbackRate: this.playbackRate,
        },
        { force },
      );
      this.presenceError = error;
      void this.refreshPresenceStatus();
      return error;
    },

    async refreshPresenceStatus() {
      try {
        const status = await api.discordPresenceStatus();
        this.presenceConnected = Boolean(status?.connected);
        this.presenceUser = status?.user ?? null;
        this.presenceError = status?.lastError ?? null;
        log.info("presence status", status);
      } catch (error) {
        this.presenceConnected = false;
        this.presenceUser = null;
        log.warn("presence status failed", error);
      }
      return this.presenceConnected;
    },

    async reconnectPresence() {
      const settings = useUiStore().settings;
      const clientId =
        settings.discordClientId.trim() || DEFAULT_DISCORD_CLIENT_ID;

      this.presenceReconnecting = true;
      try {
        const status = await api.reconnectDiscordPresence(clientId);
        this.presenceConnected = Boolean(status?.connected ?? true);
        this.presenceUser = status?.user ?? null;
        this.presenceError = null;
        log.info("presence reconnected", status);
        resetPresenceSignature();
        const error = await this.syncPresence(true);
        Notify.create(
          error
            ? { type: "negative", message: error }
            : { message: "Discord подключён заново" },
        );
        return error;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Discord недоступен";
        this.presenceConnected = false;
        this.presenceError = message;
        Notify.create({ type: "negative", message });
        return message;
      } finally {
        this.presenceReconnecting = false;
      }
    },

    async testPresence() {
      resetPresenceSignature();
      const error = await this.syncPresence(true);
      if (error) {
        Notify.create({ type: "negative", message: error });
      } else if (!useUiStore().settings.discordEnabled) {
        Notify.create({ message: "Включи показ статуса в настройках Discord" });
      } else {
        Notify.create({ message: "Статус отправлен в Discord" });
      }
    },

    persistSession() {
      if (!this.current || !this.queue.length) return;
      if (this.current.id !== this.queue[this.index]?.id || attachedSourceToken !== currentLoadToken) return;
      const recent = useRecentMusicStore();
      if (playbackAccount && recent.accountKey !== playbackAccount) return;
      lastSessionSave = Date.now();
      const snapshot = saveSession({
        account: playbackAccount || undefined,
        playlist: this.playlistSource,
        queue: toRaw(this.queue),
        sourceQueue: toRaw(this.sourceQueue.length ? this.sourceQueue : this.queue),
        shuffle: this.shuffle,
        index: this.index,
        progress: attachedSourceToken && !pendingSeek && audio.readyState >= 1 ? audio.currentTime : this.progress,
        isWave: this.isWave,
        stationId: this.stationId,
        stationSeeds: this.stationSeeds,
        stationFilters: this.stationFilters,
        stationName: this.stationName,
        waveBatchId: this.waveBatchId,
        savedAt: Date.now(),
      });
      if (snapshot && playbackAccount) recent.record(this.current, snapshot);
    },

    reservePlayback() {
      const choice = ++playbackChoice;
      return () => choice === playbackChoice;
    },

    async restoreSession(autoplay: boolean, bookmark?: PlayerSession) {
      ++playbackChoice;
      if ((!bookmark && this.current) || (bookmark && useTogetherStore().isGuest)) return false;
      const data = bookmark ?? loadSession();
      if (!data || (data.account && data.account !== useRecentMusicStore().accountKey)) return false;
      const track = data.queue[data.index];
      if (!track) return false;
      if (bookmark) {
        this.persistSession();
        ++waveRequest;
        this.pendingStation = null;
        this.waveSessionId = null;
        radioStarted = false;
      }
      playbackAccount = useRecentMusicStore().accountKey;
      this.playlistSource = data.playlist ?? null;
      this.queue = [...data.queue];
      this.sourceQueue = data.sourceQueue.length
        ? [...data.sourceQueue]
        : [...data.queue];
      this.shuffle = data.shuffle;
      this.index = data.index;
      this.isWave = data.isWave;
      this.stationId = data.stationId;
      this.stationSeeds = data.stationSeeds ?? [];
      this.stationFilters = data.stationFilters;
      this.stationName = data.stationName;
      this.waveBatchId = data.waveBatchId;
      this.seenIds = data.queue.map((t) => t.id).slice(-2000);
      this.current = track;
      this.duration = (track.duration_ms ?? 0) / 1000;
      this.progress = data.progress;
      this.pendingResume = true;
      void this.syncTray();
      log.info("session restored", track.title, data.progress);
      if (autoplay) {
        await this.loadCurrent({ startAt: data.progress, autoplay: true });
      }
      if (this.isWave && this.current?.id === track.id) void this.armWave();
      return true;
    },

    async syncTray() {
      if (phoneLayout) return;
      const track = this.current;
      const text = track
        ? `${track.title} - ${artistNames(track.artists)}`
        : "Aureon";
      await setTrayTooltip(text);
    },

    releaseMemory() {
      prefetched.clear();
      primeAudio(null);
      void api.clearStreamCache().catch(() => undefined);
      releaseMemoryCache();
      this.lyrics = null;
      this.lyricsOrigin = null;
      this.showLyrics = false;
      this.lyricsFullscreen = false;
      this.fullscreen = false;
      if (this.seenIds.length > 2000) this.seenIds = this.seenIds.slice(-2000);
      log.info("memory released");
    },

    remember(tracks: Track[]) {
      for (const t of tracks) this.seenIds.push(t.id);
      try {
        const hist = readCache<string[]>(WAVE_HISTORY_KEY) ?? [];
        const set = new Set(hist);
        for (const t of tracks) {
          if (!set.has(t.id)) {
            set.add(t.id);
            hist.push(t.id);
          }
        }
        writeCache(WAVE_HISTORY_KEY, hist.slice(-WAVE_HISTORY_LIMIT));
      } catch {}
      if (this.seenIds.length > SEEN_LIMIT) {
        this.seenIds = this.seenIds.slice(-SEEN_LIMIT);
      }
    },

    async startWave(stationId?: string, stationName?: string, filters?: string[], seeds: string[] = []) {
      ++playbackChoice;
      const request = ++waveRequest;
      const autoplay = filters === undefined || !this.isWave || !this.current || this.isPlaying;
      this.loading = true;
      this.playbackWanted = autoplay;
      this.waveError = null;
      const station = stationId ?? this.stationId ?? DEFAULT_STATION;
      this.pendingStation = station;
      try {
        void api
          .sendFeedback({ type: "radioStarted", station_id: station })
          .catch(() => undefined);

        const history = readCache<string[]>(WAVE_HISTORY_KEY) ?? [];

        const recent = new Set<string>([...history, ...(station === this.stationId ? this.seenIds : [])]);
        if (this.current) recent.add(this.current.id);
        const fresh: Track[] = [];
        let batchId: string | null = null;
        let fallback: Track[] = [];
        let sessionId: string | null = null;
        const delivered: string[] = [];

        for (let attempt = 0; attempt < 6 && !fresh.length; attempt++) {
          const res: WaveResponse = await withDeadline(api.wave(
            sessionId ? { station, sessionId, queue: delivered } : { station, filters, seeds },
          ), 12_000, "Моя волна");
          if (request !== waveRequest) return;
          if (res.radio_session_id) sessionId = res.radio_session_id;
          if (!res.tracks.length) break;
          batchId = res.batch_id ?? batchId;
          if (!fallback.length) fallback = res.tracks;
          for (const t of res.tracks) {
            delivered.push(t.id);
            if (recent.has(t.id) || fresh.some((c) => c.id === t.id)) continue;
            recent.add(t.id);
            fresh.push(t);
          }
          if (!sessionId) break;
        }

        let tracks = dedupeTracks(fresh);
        if (!tracks.length) {
          const playing = this.current?.id;
          const deduped = dedupeTracks(fallback).filter(
            (t) => t.id !== playing,
          );
          const offset = deduped.length
            ? Math.floor(Date.now() / 1000) % deduped.length
            : 0;
          tracks = offset
            ? [...deduped.slice(offset), ...deduped.slice(0, offset)]
            : deduped;
        }
        if (!tracks.length) throw new Error("Ротор вернул пустой плейлист");

        if (station !== this.stationId) this.seenIds = [];
        this.pendingStation = null;
        radioStarted = true;
        this.playlistSource = null;
        this.stationId = station;
        this.stationSeeds = seeds;
        this.stationFilters = filters;
        if (stationName) this.stationName = stationName;
        else if (station === DEFAULT_STATION) this.stationName = "Моя волна";
        this.waveBatchId = batchId;
        this.waveSessionId = sessionId;
        this.queue = [...tracks];
        this.sourceQueue = [...tracks];
        this.shuffle = false;
        this.remember(tracks);
        this.index = 0;
        this.isWave = true;
        writeCache(`wave.last.${station}`, tracks.slice(0, 30));
        const start = this.loadCurrent({ autoplay: this.playbackWanted });
        if (sessionId && tracks.length < 8) void this.extendWave();
        await start;
      } catch (e) {
        if (request !== waveRequest) return;
        const message =
          e instanceof Error ? e.message : "Не удалось запустить волну";
        this.waveError = message;
        Notify.create({ type: "negative", message });
      } finally {
        if (request === waveRequest && this.pendingStation === station) {
          this.pendingStation = null;
          this.loading = false;
        }
      }
    },

    async playQueue(
      tracks: Track[],
      startIndex = 0,
      opts?: { wave?: boolean; batchId?: string | null; playlist?: PlaylistSource },
    ) {
      this.persistSession();
      ++waveRequest;
      this.playlistSource = opts?.playlist ?? null;
      this.sourceQueue = [...tracks];
      this.queue = [...tracks];
      this.shuffle = false;
      this.index = startIndex;
      this.isWave = opts?.wave ?? false;
      this.waveBatchId = opts?.batchId ?? null;
      radioStarted = false;
      await this.loadCurrent();
    },

    async loadCurrent(opts?: { startAt?: number; autoplay?: boolean; automatic?: boolean }) {
      ++playbackChoice;
      if (this.pendingStation) {
        ++waveRequest;
        this.pendingStation = null;
      }
      playbackAccount = useRecentMusicStore().accountKey;
      ++lyricsRequest;
      this.lyricsLoading = false;

      const token = nextSourceToken();
      currentLoadToken = token;
      attachedSourceToken = 0;
      resetSeekBurst();
      this.playbackWanted = opts?.autoplay ?? true;
      playDiagnostic(token, this.queue[this.index]?.id ?? '', 'select');
      cancelFade(this.muted ? 0 : this.volume);
      cancelPendingAudioSeek();
      if (!opts?.automatic || !audio.ended) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      this.isPlaying = false;
      await this.performLoad(opts, token);
    },

    async performLoad(opts?: { startAt?: number; autoplay?: boolean; automatic?: boolean }, token = nextSourceToken()) {
      if (currentLoadToken !== token) {
        cancelPendingAudioSeek();
        resetSeekBurst();
        this.playbackWanted = opts?.autoplay ?? true;
      }
      currentLoadToken = token;
      attachedSourceToken = 0;
      let track = this.queue[this.index];
      if (!track) return;
      if (useUiStore().settings.skipAiTracks && !isLibraryTrack(track.id)) {
        this.loading = true;
        // Bound the search to this queue; an all-AI queue must stop, not loop.
        let extended = false;
        while (track && useUiStore().settings.skipAiTracks && !isLibraryTrack(track.id)) {
          const result = await api.aiCheckTracks([track.id]).catch(() => []);
          if (!isCurrentToken(token)) return;
          if (!useUiStore().settings.skipAiTracks || !result.some(item => item.id === track!.id && item.ai)) break;
          if (this.index === this.queue.length - 1 && this.isWave && !extended) {
            extended = true;
            await this.extendWave();
            if (!isCurrentToken(token)) return;
          }
          if (this.index >= this.queue.length - 1) {
            this.current = null;
            this.lyrics = null;
            this.progress = 0;
            this.duration = 0;
            this.pendingResume = false;
            this.loading = false;
            Notify.create({ message: "В очереди больше нет треков, прошедших AI-фильтр" });
            return;
          }
          this.index += 1;
          track = this.queue[this.index];
          opts = { autoplay: opts?.autoplay ?? true };
        }
        if (!track) { this.loading = false; return; }
      }
      if (
        useUiStore().settings.autoSkipDisliked &&
        useLibraryStore().disliked(track.id) &&
        skipGuard < 30 &&
        this.index < this.queue.length - 1
      ) {
        skipGuard += 1;
        this.index += 1;
        await this.performLoad(opts, token);
        return;
      }
      skipGuard = 0;
      const startAt = Math.max(0, opts?.startAt ?? 0);
      const autoplay = opts?.autoplay ?? true;
      this.pendingResume = false;
      this.current = track;
      this.progress = startAt;
      lastProgress = startAt;
      quietSince = 0;
      useStatsStore().begin(track);
      this.duration = (track.duration_ms ?? 0) / 1000;
      if (startAt > 0) requestAudioSeek(this, startAt, token);
      this.loading = true;
      this.lyrics = null;
      this.lyricsError = null;
      this.lyricsOrigin = null;
      this.lyricsPick = null;
      const ui = useUiStore().settings;
      const fadeMs = ui.crossfadeEnabled && opts?.automatic
        ? Math.round(Math.max(0, ui.crossfadeSeconds) * 1000) : 0;
      stallAt = startAt;
      stallSince = 0;
      recoverStep = 0;
      try {
        const started = performance.now();
        if (!isCurrentToken(token)) return;

        let source: string | null = null;
        this.playingLocal = false;
        this.censorReplaced = false;
        this.censorAvailable = false;

        if(isLibraryTrack(track.id)) {
          source=prefetched.get(track.id)?.url ?? await localTrackSource(track.id);
          prefetched.delete(track.id);
          if(!isCurrentToken(token))return;
          this.playingLocal=true;this.currentCodec=null;this.currentBitrate=null;this.currentSource='local-library';
        }

        const custom = isLibraryTrack(track.id) ? null : overrideUrl(track.id);
        if (custom) {
          source = custom;
          this.censorReplaced = true;
          this.currentCodec = null;
          this.currentBitrate = null;
          this.currentSource = "custom-replacement";
          log.info("source from custom replacement", track.title);
        }

        if (!source && ui.censorBypass) {
          void ensureCensorList();
          const replacement = censorUrl(track.id);
          this.censorAvailable = Boolean(replacement);
          if (replacement && !prefersOriginal(track.id)) {
            source = replacement;
            this.censorReplaced = true;
            this.currentCodec = null;
            this.currentBitrate = null;
            log.info("source from FckCensor", track.title);
          }
        }

        const ready = source ? undefined : prefetched.get(track.id);
        if (ready && !ready.censored && (!ready.local || ui.preferLocalFiles)) {
          prefetched.delete(track.id);
          source = ready.url;
          this.playingLocal = ready.local;
          this.censorReplaced = ready.censored;
          this.currentCodec = ready.codec;
          this.currentBitrate = ready.bitrate;
          this.currentSource = ready.source;
          logQuality({
            title: track.title,
            codec: ready.codec,
            bitrate: ready.bitrate,
            source: ready.source,
            requested: this.quality,
          });
          log.info("source from prefetch", track.title);
        }

        if (!source && ui.preferLocalFiles) {
          const local = await withDeadline(api
            .findLocalTrack(track.id, ui.downloadDir || null), 3000, 'Локальный файл')
            .catch(() => null);
          if (!isCurrentToken(token)) return;
          if (local) {
            source = convertFileSrc(local);
            this.playingLocal = true;
            this.currentCodec = local.split(".").pop() ?? null;
            this.currentBitrate = null;
            this.currentSource = "local-file";
            logQuality({
              title: track.title,
              codec: this.currentCodec,
              bitrate: null,
              source: "local-file",
              requested: this.quality,
            });
            log.info("source from disk", local);
          }
        }

        if (!source) {
          playDiagnostic(token, track.id, 'request-source');
          const stream = await withDeadline(api.stream(track.id, this.quality), 20000, 'Получение потока');
          if (!isCurrentToken(token)) return;
          this.currentCodec = stream.codec;
          this.currentBitrate = stream.bitrate;
          this.currentSource = stream.source;
          source = proxyStream(stream.url);
          logQuality({
            title: track.title,
            codec: stream.codec,
            bitrate: stream.bitrate,
            source: stream.source,
            requested: this.quality,
          });
        }

        if (!isCurrentToken(token)) return;
        playDiagnostic(token, track.id, 'source-ready');
        const target = this.muted ? 0 : this.volume;
        cancelFade(fadeMs > 0 && autoplay ? 0 : target);
        const primed = startAt === 0 && usePrimedAudio(source);
        if (!primed) {
          primeAudio(null);
          audio.src = source;
        }
        audio.playbackRate = this.playbackRate;
        useEqualizerStore().apply();
        if (!primed) audio.load();
        attachedSourceToken = token;
        retryPendingSeek?.();
        if (this.playbackWanted) {
          await withDeadline(safePlay(token), 15000, 'Загрузка аудио');
          if (!isCurrentToken(token)) return;
          if (!this.playbackWanted) audio.pause();
          if (fadeMs > 0 && this.playbackWanted && isCurrentToken(token)) {
            void fadeIn(target, Math.min(fadeMs, 2500));
          }
        } else {
          this.isPlaying = false;
        }
        this.persistSession();
        playDiagnostic(token, track.id, 'ready', performance.now() - started);
        void this.syncTray();
        void this.syncPresence(true);
        void this.prefetchNext();
        if (this.isWave && !isLibraryTrack(track.id)) {
          void api.sendFeedback({
            type: "trackStarted",
            track_id: track.id,
            batch_id: this.waveBatchId,
            station_id: this.stationId ?? undefined,
          });
        }
        if (this.showLyrics) void this.loadLyrics();
      } catch (e) {
        const name = (e as DOMException | undefined)?.name;
        log.error("loadCurrent failed", e);
        if (!isCurrentToken(token) || name === "AbortError") return;
        playDiagnostic(token, track.id, name === 'NotAllowedError' ? 'gesture-required' : 'failed');
        if (name === "NotAllowedError") {
          this.isPlaying = false;
          resumeOnGesture(() => {
            if (isCurrentToken(token)) void safePlay(token).catch(() => undefined);
          });
          return;
        }
        cancelFade(this.muted ? 0 : this.volume);
        cancelPendingAudioSeek();
        attachedSourceToken = 0;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        this.isPlaying = false;
        Notify.create({
          type: "negative",
          message:
            e instanceof Error ? e.message : "Не удалось воспроизвести трек",
        });
      } finally {
        if (isCurrentToken(token) && !this.pendingStation) this.loading = false;
        if (isCurrentToken(token) && fadeMs === 0) {
          cancelFade(this.muted ? 0 : this.volume);
        }
      }
    },

    dedupeQueue() {
      const seen = new Set<string>();
      const cleaned: Track[] = [];
      let index = this.index;
      this.queue.forEach((track, position) => {
        if (track?.id && !seen.has(track.id)) {
          seen.add(track.id);
          cleaned.push(track);
          return;
        }
        if (position <= index && index > 0) index -= 1;
      });
      if (cleaned.length !== this.queue.length) {
        this.queue = cleaned;
        this.index = Math.min(index, Math.max(cleaned.length - 1, 0));
      }
      const cleanedSource = dedupeTracks(this.sourceQueue);
      if (cleanedSource.length !== this.sourceQueue.length) {
        this.sourceQueue = cleanedSource;
      }
    },

    async prefetchNext() {
      const token = currentLoadToken;
      const ui = useUiStore().settings;
      const quality = this.quality;
      if (
        this.isWave &&
        !this.fetchingMore &&
        this.index >= this.queue.length - 2
      ) {
        if (this.queue[this.index + 1]) void this.extendWave();
        else await this.extendWave();
      }
      if (token !== currentLoadToken) return;
      const nextTrack = this.queue[this.index + 1];
      if (!nextTrack) { primeAudio(null); return; }
      const prime = (id: string, url: string) => {
        if (token !== currentLoadToken || this.queue[this.index + 1]?.id !== id || this.quality !== quality) return false;
        primeAudio(url);
        return true;
      };
      if (isLibraryTrack(nextTrack.id)) {
        let entry = prefetched.get(nextTrack.id);
        if (!entry) {
          try {
            const url = await localTrackSource(nextTrack.id);
            entry = { url, codec: null, bitrate: null, local: true, censored: false, source: "local-library" };
            rememberPrefetch(nextTrack.id, entry);
          } catch {}
        }
        if (entry) prime(nextTrack.id, entry.url);
      } else {
        const custom = overrideUrl(nextTrack.id);
        const replacement = ui.censorBypass && !prefersOriginal(nextTrack.id) ? censorUrl(nextTrack.id) : null;
        const cached = prefetched.get(nextTrack.id);
        const url = custom || replacement || (cached && !cached.censored && (!cached.local || ui.preferLocalFiles) ? cached.url : null);
        if (url) prime(nextTrack.id, url);
      }
      const targets = this.queue.slice(this.index + 1, this.index + (ui.economyMode ? 2 : 3))
        .filter((track): track is Track => Boolean(track))
        .filter((track) => !isLibraryTrack(track.id) && !prefetched.has(track.id));
      await Promise.all(
        targets.map(async (next) => {
          const custom = overrideUrl(next.id);
          if (custom) { prime(next.id, custom); return; }
          if (ui.censorBypass && !prefersOriginal(next.id)) {
            const censored = censorUrl(next.id);
            if (censored) {
              rememberPrefetch(next.id, {
                url: proxyStream(censored),
                codec: null,
                bitrate: null,
                local: false,
                censored: true,
                source: "censor-replacement",
              });
              if (!prime(next.id, censored) && !ui.economyMode) void api.prefetchStream(censored).catch(() => undefined);
              return;
            }
          }
          try {
            if (ui.preferLocalFiles) {
              const local = await api
                .findLocalTrack(next.id, ui.downloadDir || null)
                .catch(() => null);
              if (local) {
                rememberPrefetch(next.id, {
                  url: convertFileSrc(local),
                  codec: local.split(".").pop() ?? null,
                  bitrate: null,
                  local: true,
                  censored: false,
                  source: "local-file",
                });
                prime(next.id, convertFileSrc(local));
                log.info("prefetched from disk", next.title);
                return;
              }
            }
            const stream = await api.stream(next.id, quality);
            if (quality !== this.quality) return;
            rememberPrefetch(next.id, {
              url: proxyStream(stream.url),
              codec: stream.codec,
              bitrate: stream.bitrate,
              local: false,
              censored: false,
              source: stream.source,
            });
            if (!prime(next.id, proxyStream(stream.url)) && !ui.economyMode) await api.prefetchStream(stream.url).catch(() => undefined);
            log.info("prefetched from network", next.title, stream.codec);
          } catch (error) {
            log.warn("prefetch failed", next.title, error);
          }
        }),
      );
    },

    async loadLyrics(force = false, mode?: LyricsSource) {
      const track = this.current;
      if (!track) return;
      if (!force && this.lyrics?.track_id === track.id) return;
      const request = ++lyricsRequest;
      const isLatest = () => request === lyricsRequest && this.current?.id === track.id;

      if(isLibraryTrack(track.id)) {
        this.lyricsLoading=true;this.lyricsError=null;this.lyricsOrigin=null;
        try {const lyrics=await localTrackLyrics(track.id);if(!isLatest())return;this.lyrics=lyrics;this.lyricsOrigin=lyrics?'local':null;this.lyricsError=lyrics?null:'В файле нет текста песни';}
        catch {if(isLatest()){this.lyrics=null;this.lyricsError='Не удалось прочитать текст из файла';}}
        finally {if(isLatest())this.lyricsLoading=false;}
        return;
      }

      const pick = mode ?? this.lyricsPick ?? undefined;
      this.lyricsLoading = true;
      this.lyricsError = null;

      const key = pick ? `lyrics.${track.id}.${pick}` : `lyrics.${track.id}`;
      const cached = force ? null : readCache<Lyrics>(key);
      if (hasText(cached)) {
        this.lyrics = cached;
        this.lyricsLoading = false;
      } else {
        this.lyrics = null;
      }

      try {
        const found = await loadTrackLyrics(track, pick, force);
        if (!isLatest()) return;
        if (found) {
          this.lyrics = found.lyrics;
          this.lyricsOrigin = found.origin;
          this.lyricsError = null;
          writeCache(key, found.lyrics);
        } else if (!hasText(this.lyrics)) {
          this.lyrics = null;
          this.lyricsOrigin = null;
          this.lyricsError = "Текста для этого трека нет";
        }
      } catch {
        if (!isLatest()) return;
        if (!hasText(this.lyrics)) {
          this.lyrics = null;
          this.lyricsOrigin = null;
          this.lyricsError = "Не удалось загрузить текст";
        }
      } finally {
        if (isLatest()) this.lyricsLoading = false;
      }

      // Keep the lyrics view open on a miss so retry/source controls remain available.
    },

    async setLyricsSource(mode: LyricsSource | null, force = false) {
      if (this.lyricsPick === mode && !force) return;
      this.lyricsPick = mode;
      this.lyrics = null;
      this.lyricsOrigin = null;
      await this.loadLyrics(true, mode ?? undefined);
    },

    toggleLyrics() {
      if (!this.current) {
        this.showLyrics = false;
        return;
      }
      this.showLyrics = !this.showLyrics;
      if (this.showLyrics) void this.loadLyrics();
    },

    closeLyrics() {
      this.showLyrics = false;
      this.lyricsFullscreen = false;
    },

    openFullscreen() {
      if (!this.current) return;
      this.lyricsFullscreen = false;
      this.showLyrics = false;
      this.fullscreen = true;
    },

    closeFullscreen() {
      this.fullscreen = false;
    },

    toggleFullscreen() {
      if (this.fullscreen) this.closeFullscreen();
      else this.openFullscreen();
    },

    async openLyricsFullscreen() {
      if (!this.current) return;
      this.fullscreen = false;
      this.showLyrics = true;
      this.lyricsFullscreen = true;
      await this.loadLyrics();
    },
    toggleLyricsFullscreen() {
      this.lyricsFullscreen = !this.lyricsFullscreen;
    },

    async useOriginalVersion(id: string, original: boolean) {
      if (!setPrefersOriginal(id, original)) return;
      prefetched.delete(id);
      if (this.current?.id !== id) return;
      const position = audio.currentTime;
      const wasPlaying = !audio.paused;
      await this.loadCurrent({ startAt: position, autoplay: wasPlaying });
    },

    async setQuality(quality: Quality) {
      if (quality === this.quality) return;
      this.quality = quality;
      this.persist();
      prefetched.clear();
      primeAudio(null);
      if (!this.current) return;
      if (overrideUrl(this.current.id)) return;
      const position = audio.currentTime;
      const wasPlaying = !audio.paused;
      await this.loadCurrent({ startAt: position, autoplay: wasPlaying });
    },

    setPlaybackRate(rate: number) {
      this.playbackRate = rate;
      audio.playbackRate = rate;
      this.persist();
      void this.syncPresence(true);
    },

    cycleRepeat() {
      const order: RepeatMode[] = ["off", "all", "one"];
      const next = order[(order.indexOf(this.repeat) + 1) % order.length];
      this.repeat = next ?? "off";
      this.persist();
    },

    setRepeat(mode: RepeatMode) {
      this.repeat = mode;
      this.persist();
    },

    toggleShuffle() {
      if (!this.queue.length) return;
      if (this.shuffle) {
        const currentId = this.current?.id;
        this.queue = [...this.sourceQueue];
        this.index = Math.max(
          0,
          this.queue.findIndex((t) => t.id === currentId),
        );
        this.shuffle = false;
        return;
      }

      const rest = this.queue.filter((_, i) => i !== this.index);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const a = rest[i];
        const b = rest[j];
        if (a && b) {
          rest[i] = b;
          rest[j] = a;
        }
      }
      const head = this.queue[this.index];
      this.queue = head ? [head, ...rest] : rest;
      this.index = 0;
      this.shuffle = true;
    },

    toggle() {
      ++playbackChoice;
      if (!this.current && !this.pendingStation) return;
      if (this.loading) {
        this.setPlaying(!this.playbackWanted);
        return;
      }
      if (this.pendingResume || !audio.getAttribute('src') || audio.error) {
        void this.loadCurrent({ startAt: this.progress, autoplay: true });
        return;
      }
      if (audio.paused) void safePlay();
      else audio.pause();
    },

    setPlaying(wanted: boolean) {
      ++playbackChoice;
      this.playbackWanted = wanted;
      if (!wanted) { audio.pause(); return; }
      if (this.pendingStation) return;
      if (!this.current) return;
      if (this.loading) {
        if (attachedSourceToken && attachedSourceToken === currentLoadToken && audio.paused) {
          void safePlay(currentLoadToken).catch(() => undefined);
        }
        return;
      }
      if (this.pendingResume || !audio.getAttribute('src') || audio.error) {
        void this.loadCurrent({ startAt: this.progress, autoplay: true });
      } else if (audio.paused) void safePlay();
    },

    async next(auto = false) {
      if (useTogetherStore().isGuest || (auto && this.pendingStation)) return;
      const choice = auto ? playbackChoice : ++playbackChoice;
      if (auto && this.repeat === "one") {
        if(this.current)useStatsStore().begin(this.current);
        this.seek(0);
        await safePlay();
        return;
      }

      if (this.isWave && this.current && !isLibraryTrack(this.current.id)) {
        void api
          .sendFeedback({
            type: auto ? "trackFinished" : "skip",
            track_id: this.current.id,
            batch_id: this.waveBatchId,
            station_id: this.stationId ?? undefined,
            total_played_seconds: this.progress,
          })
          .catch(() => undefined);
      }

      if (this.isWave && this.index >= this.queue.length - 2) {
        if (this.queue[this.index + 1]) void this.extendWave();
        else {
          const token = currentLoadToken;
          await this.extendWave();
          if (token !== currentLoadToken || choice !== playbackChoice) return;
        }
      }

      if (this.index < this.queue.length - 1) {
        this.persistSession();
        this.index += 1;
        await this.loadCurrent({ automatic: auto });
        return;
      }

      const ui = useUiStore().settings;

      if (
        this.queue.length &&
        (this.repeat === "all" || ui.repeatPlaylistAlways)
      ) {
        this.index = 0;
        await this.loadCurrent({ automatic: auto });
        return;
      }

      if (ui.autoWaveOnQueueEnd && (await this.continueWithWave())) return;
      if (choice !== playbackChoice) return;

      this.isPlaying = false;
      audio.pause();
    },

    async ensureRadioStarted() {
      if (!this.isWave || radioStarted) return;
      const station = this.stationId ?? DEFAULT_STATION;
      this.stationId = station;
      radioStarted = true;
      await api
        .sendFeedback({ type: "radioStarted", station_id: station })
        .catch(() => undefined);
    },

    async armWave() {
      if (useTogetherStore().isGuest) return;
      if (!this.isWave) return;
      radioStarted = false;
      const station = this.stationId ?? DEFAULT_STATION;
      this.stationId = station;
      if (!this.stationName) {
        this.stationName = station === DEFAULT_STATION ? "Моя волна" : "Волна";
      }
      await this.ensureRadioStarted();
      if (this.index >= this.queue.length - 2) {
        const added = await this.extendWave();
        if (!added) log.warn("wave did not extend after restart", station);
      }
      this.waveError = null;
      log.info("wave armed", station, this.queue.length - this.index - 1);
    },

    async rescueWave(station: string) {
      const request = waveRequest;
      const session = this.waveSessionId;
      try {
        const res = await api.wave(
          this.waveSessionId
            ? { station, sessionId: this.waveSessionId, queue: this.queue.filter(t=>!isLibraryTrack(t.id)).map((t) => t.id) }
            : { station, seeds: this.stationSeeds, filters: this.stationFilters },
        );
        if (request !== waveRequest || session !== this.waveSessionId) return 0;
        if (res.radio_session_id) this.waveSessionId = res.radio_session_id;
        if (res.batch_id) this.waveBatchId = res.batch_id;
        const playing = this.current?.id;
        const all = dedupeTracks(res.tracks).filter((t) => t.id !== playing);
        if (!all.length) return 0;
        const inQueue = new Set(this.queue.map((t) => t.id));
        const tail = all.filter((t) => !inQueue.has(t.id));
        if (tail.length) {
          this.queue.push(...tail);
          if (this.sourceQueue !== this.queue) this.sourceQueue.push(...tail);
          this.remember(tail);
          this.dedupeQueue();
          return tail.length;
        }
        this.queue.push(...all);
        if (this.sourceQueue !== this.queue) this.sourceQueue.push(...all);
        return all.length;
      } catch (error) {
        log.warn("rescueWave failed", error);
        return 0;
      }
    },

    async continueWithWave(): Promise<boolean> {
      if (useTogetherStore().isGuest) return false;
      const ui = useUiStore().settings;
      const choice = playbackChoice;
      const seed = this.queue[this.index] ?? this.current;
      const personal = ui.autoWaveSource === "personal" || !seed || isLibraryTrack(seed.id);
      const station = personal ? DEFAULT_STATION : `track:${seed?.id}`;
      try {
        const res = await api.wave({ station });
        if (choice !== playbackChoice) return false;
        const all = dedupeTracks(res.tracks).filter((t) => t.id !== seed?.id);
        const inQueue = new Set(this.queue.map((t) => t.id));
        const fresh = all.filter((t) => !inQueue.has(t.id));
        const tracks = fresh.length ? fresh : all;
        if (!tracks.length) return false;

        this.stationId = station;
        this.stationName = personal
          ? "Моя волна"
          : `Волна по «${seed?.title ?? "плейлисту"}»`;
        this.stationSeeds = [];
        this.stationFilters = undefined;
        this.waveBatchId = res.batch_id ?? null;
        this.waveSessionId = res.radio_session_id ?? null;
        this.isWave = true;
        radioStarted = false;
        void this.ensureRadioStarted();

        this.queue.push(...tracks);
        if (this.sourceQueue !== this.queue) this.sourceQueue.push(...tracks);
        this.remember(tracks);
        this.index += 1;
        Notify.create({
          message: personal
            ? "Очередь закончилась - включаю мою волну"
            : "Очередь закончилась - включаю волну по плейлисту",
        });
        log.info("queue continued with wave", station, tracks.length);
        await this.loadCurrent();
        return true;
      } catch (error) {
        log.warn("continueWithWave failed", error);
        return false;
      }
    },

    watchStall() {
      if (!this.current || audio.paused || this.loading || this.pendingResume) {
        stallAt = audio.currentTime;
        stallSince = 0;
        return;
      }
      if (Math.abs(audio.currentTime - stallAt) > 0.05) {
        stallAt = audio.currentTime;
        stallSince = 0;
        recoverStep = 0;
        return;
      }
      const now = Date.now();
      if (stallSince === 0) {
        stallSince = now;
        return;
      }
      if (now - stallSince < 5000) return;
      stallSince = now;
      void this.recoverPlayback(audio.currentTime, false);
    },

    async recoverPlayback(at: number, hard: boolean) {
      const now = Date.now();
      if (now - lastRecover < 4000) return;
      lastRecover = now;
      const track = this.current;
      if (!track) return;
      const position = pendingSeek?.trackId === track.id
        ? pendingSeek.seconds
        : Number.isFinite(at) && at > 0 ? at : this.progress;
      recoverStep = hard ? 3 : recoverStep + 1;
      log.warn(
        "playback stuck, recovering",
        track.title,
        position,
        recoverStep,
      );

      if (recoverStep < 3) {
        if (pendingSeek?.trackId === track.id) retryPendingSeek?.();
        else {
          try { audio.currentTime = Math.max(0, position + 0.4); }
          catch {}
        }
        await safePlay().catch(() => undefined);
        return;
      }

      recoverStep = 0;
      prefetched.delete(track.id);
      await this.loadCurrent({ startAt: position, autoplay: true });
    },

    async extendWave() {
      if (useTogetherStore().isGuest || !this.isWave || this.pendingStation) return 0;
      const request = waveRequest;
      if (pendingExtension?.request === request) return pendingExtension.promise;
      this.fetchingMore = true;
      const promise = this.fetchWaveBatch(request);
      pendingExtension = { request, promise };
      try {
        return await promise;
      } finally {
        if (pendingExtension?.promise === promise) {
          pendingExtension = null;
          this.fetchingMore = false;
        }
      }
    },

    async fetchWaveBatch(request: number) {
      let added = 0;
      try {
        await this.ensureRadioStarted();
        if (request !== waveRequest) return 0;
        const station = this.stationId ?? DEFAULT_STATION;
        for (let attempt = 0; attempt < 4 && added === 0; attempt++) {
          const session = this.waveSessionId;
          const res = await api.wave(
            this.waveSessionId
              ? {
                  station,
                  sessionId: this.waveSessionId,
                  queue: this.queue.filter(t=>!isLibraryTrack(t.id)).map((t) => t.id),
                }
              : { station, seeds: this.stationSeeds, filters: this.stationFilters },
          );
          if (request !== waveRequest || session !== this.waveSessionId) return 0;
          if (res.radio_session_id) this.waveSessionId = res.radio_session_id;
          if (res.batch_id) this.waveBatchId = res.batch_id;

          const known = new Set([
            ...this.seenIds,
            ...this.queue.map((t) => t.id),
          ]);
          const fresh: Track[] = [];
          for (const t of res.tracks) {
            if (known.has(t.id)) continue;
            known.add(t.id);
            fresh.push(t);
          }
          if (fresh.length) {
            this.queue.push(...fresh);
            if (this.sourceQueue !== this.queue) {
              this.sourceQueue.push(...fresh);
            }
            this.remember(fresh);
            this.dedupeQueue();
            added = fresh.length;
          }
        }
        if (added === 0) added = await this.rescueWave(station);
      } catch (error) {
        log.warn("extendWave failed", error);
      }
      return added;
    },

    async prev() {
      ++playbackChoice;
      if (this.progress > 3) {
        this.seek(0);
        return;
      }
      if (this.hasPrev) {
        this.index -= 1;
        await this.loadCurrent();
      }
    },

    seek(seconds: number) {
      if (fadingTrack === currentLoadToken) {
        cancelFade(this.muted ? 0 : this.volume);
        fadingTrack = 0;
      }
      if (!this.current || !Number.isFinite(seconds)) return;
      ++playbackChoice;
      const limit = Number.isFinite(this.duration) && this.duration > 0 ? this.duration : seconds;
      const target = Math.max(0, Math.min(seconds, limit));
      this.progress = target;
      lastProgress = target;
      const now = performance.now();
      const ready = this.pendingResume || (attachedSourceToken === currentLoadToken && audio.readyState > 0 && !retryPendingSeek);
      const burst = ready && now - lastSeekAt < 185;
      lastSeekAt = ready ? now : -Infinity;
      const token = currentLoadToken;
      const trackId = this.current.id;
      if (!this.pendingResume) requestAudioSeek(this, target, token, burst);
      stallAt = target;
      stallSince = 0;
      quietSince = 0;
      if (seekCommit !== null) clearTimeout(seekCommit);
      if (this.pendingResume && !burst) this.persistSession();
      seekCommit = setTimeout(() => {
        seekCommit = null;
        if (token !== currentLoadToken || this.current?.id !== trackId) return;
        if (!this.pendingResume || burst) this.persistSession();
        if (this.isPlaying && !this.loading) void this.syncPresence(true);
      }, 320);
    },

    setVolume(v: number) {
      const target = Math.max(0, Math.min(1, v));
      this.volume = target;
      this.muted = target <= 0.001;
      void fadeTo(target, 140);
      this.persist();
    },

    toggleMute() {
      this.muted = !this.muted;
      const target = this.muted ? 0 : this.volume;
      void fadeTo(target, 160);
      this.persist();
    },

    playNext(track: Track) {
      if (!this.queue.length) {
        void this.playQueue([track], 0);
        return;
      }
      this.queue.splice(this.index + 1, 0, track);
      this.sourceQueue = [...this.queue];
      Notify.create({ message: "Играет следующим" });
    },

    enqueue(track: Track) {
      if (!this.queue.length) {
        void this.playQueue([track], 0);
        return;
      }
      this.queue.push(track);
      this.sourceQueue = [...this.queue];
      Notify.create({ message: "Добавил в конец очереди" });
    },

    async waveByTrack(track: Track) {
      if(isLibraryTrack(track.id))return;
      await this.startWave(`track:${track.id}`, `Волна по «${track.title}»`);
    },

    async like() {
      if (!this.current) return;
      await useLibraryStore().toggleLike(this.current);
    },

    async dislike() {
      if (!this.current) return;
      const track = this.current;
      await useLibraryStore().dislike(track);
      if (this.isWave && !isLibraryTrack(track.id)) {
        await api
          .sendFeedback({
            type: "dislike",
            track_id: track.id,
            station_id: this.stationId ?? undefined,
          })
          .catch(() => undefined);
      }
      await this.next(false);
    },
  },
});
