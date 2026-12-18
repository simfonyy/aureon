<template>
  <q-page class="home-page">
    <q-scroll-area class="home-scroll">
      <div class="home-content" @pointerover="lightCover">
        <header v-if="!phoneLayout" class="home-topline">
          <h1>{{ greeting }}</h1>
          <button class="home-library-link" type="button" @click="router.push('/library')">
            <Icon name="search" :size="15" /><span>В библиотеке</span>
          </button>
        </header>

        <HomeWaveFeature v-if="!phoneLayout" />
        <HomeDiscovery :featured="phoneLayout" :select-leads="selectLeadReleases" :favorite-artists="favoriteArtists">
          <template #lead="{ releases, playAlbum, loadingAlbum, empty }">
            <HomeSpotlight :releases="releases" :loading-album="loadingAlbum" @play="playAlbum">
              <LibraryHint v-if="empty && !loading && !visiblePlaylists.length && !wheel.length" icon="note"
                heading="Подборок пока нет" description="Найди трек в Яндекс Музыке или открой музыку с компьютера.">
                <router-link class="btn" to="/search"><Icon name="search" :size="15" />Поиск</router-link>
                <button class="btn" type="button" @click="tools.open = 'library'">Локальная музыка</button>
              </LibraryHint>
            </HomeSpotlight>
          </template>
          <div :class="phoneLayout ? 'home-shortcuts-phone' : 'home-shortcuts'">
          <button
            v-if="phoneLayout && player.current && player.pendingResume"
            class="home-resume"
            type="button"
            :disabled="player.loading"
            @click="player.setPlaying(true)"
          >
            <span class="home-resume-cover">
              <CoverThumb :limit="200" v-if="player.current.cover_url" :src="player.current.cover_url" />
              <Icon v-else name="album" :size="23" />
            </span>
            <span class="home-resume-copy">
              <strong>Продолжить</strong>
              <span>{{ player.current.title }} · {{ artistNames(player.current.artists) }}</span>
            </span>
            <span v-if="player.progress > 0" class="home-resume-position">{{ formatDuration(player.progress * 1000) }}</span>
            <span class="home-resume-play">
              <q-spinner v-if="player.loading" size="16px" />
              <Icon v-else name="play" :size="18" />
            </span>
          </button>

          <HomeQuickLaunch :show-wave="phoneLayout" :playlists="visiblePlaylists" @open-wave="openWave"
            @open-playlist="openPlaylist">
            <template #playlist-menu="{ playlist }">
              <HomePlaylistMenu :pl="playlist" @play="playPlaylist" @rename="rename" @remove="removePlaylist" />
            </template>
          </HomeQuickLaunch>
          </div>
        </HomeDiscovery>

        <HomeShelf v-if="picks.length" id="home-picks" label="Новое для тебя">
          <article v-for="p in picks" :key="`${p.kind}-${p.id}`" class="home-card">
            <div class="home-card-art" :class="{ round: p.kind === 'artist' }"
              :data-home-album-cover="p.kind === 'album' ? String(p.id) : undefined"
              :style="p.color ? { background: p.color } : {}">
              <button class="home-cover-open" type="button" :aria-label="`Открыть: ${p.name}`" @click="openPick(p, $event)">
                <CoverThumb :limit="200" v-if="p.cover_url" loading="lazy" :src="p.cover_url" />
                <Icon v-else :name="p.kind === 'artist' ? 'person' : 'album'" :size="38" class="faint" />
              </button>
              <HomePlayingBadge v-if="p.kind === 'album' && String(player.current?.album_id) === String(p.id)" />
              <button class="home-card-play" type="button" :aria-label="`Слушать: ${p.name}`" @click.stop="playPick(p)">
                <Icon name="play" :size="18" />
              </button>
            </div>
            <button class="home-card-title" type="button" :title="p.name" @click="openPick(p, $event)"><span>{{ p.name }}</span></button>
            <p class="home-card-subtitle" :title="p.artists.length ? artistNames(p.artists) : p.description || ''">
              {{ p.artists.length ? artistNames(p.artists) : p.description }}
            </p>
                            <q-menu context-menu touch-position class="menu">
                  <div class="menu-body" style="min-width: 212px">
                    <div class="menu-item" v-close-popup @click="playPick(p)">
                      <Icon name="play" :size="17" />
                      <span>Слушать</span>
                    </div>
                    <div class="menu-item" v-close-popup @click="openPick(p)">
                      <Icon
                        :name="p.kind === 'artist' ? 'artist' : 'album'"
                        :size="17"
                      />
                      <span>{{
                        p.kind === "artist"
                          ? "Открыть артиста"
                          : "Открыть альбом"
                      }}</span>
                    </div>
                    <div class="menu-item" v-close-popup @click="waveFrom(p)">
                      <Icon name="wave" :size="17" />
                      <span>Волна по этому</span>
                    </div>
                  </div>
                </q-menu>
          </article>
        </HomeShelf>

        <HomeShelf v-if="waves.length" id="home-stations" label="Станции" more-label="Все станции" @more="openWave">
          <div v-for="w in waves" :key="w.id" class="home-station">
            <button class="home-station-open" type="button" @click="playWave(w)">
              <span class="home-station-art" :style="w.color ? { background: w.color } : {}">
                <CoverThumb :limit="200" v-if="w.cover_url" loading="lazy" :src="w.cover_url" />
                <Icon v-else name="wave" :size="24" />
                <span class="home-station-play"><Icon name="play" :size="18" /></span>
              </span>
              <span class="home-station-copy"><strong :title="w.name">{{ w.name }}</strong><small :title="w.description || ''">{{ w.description }}</small></span>
            </button>
                            <q-menu context-menu touch-position class="menu">
                  <div class="menu-body" style="min-width: 200px">
                    <div class="menu-item" v-close-popup @click="playWave(w)">
                      <Icon name="play" :size="17" />
                      <span>Запустить волну</span>
                    </div>
                    <div
                      class="menu-item"
                      v-close-popup
                      @click="router.push('/wave')"
                    >
                      <Icon name="wave" :size="17" />
                      <span>Открыть страницу волны</span>
                    </div>
                  </div>
                </q-menu>
          </div>
        </HomeShelf>

        <section v-if="otherPlaylists.length" class="home-playlists" aria-labelledby="home-playlists-title">
          <div class="home-section-head">
            <h2 id="home-playlists-title">Твои плейлисты</h2>
            <button class="more-link" type="button" @click="router.push('/playlists')">
              <span>Все плейлисты</span><Icon name="chevronRight" :size="14" />
            </button>
          </div>
          <div class="home-playlist-grid">
            <div v-for="pl in otherPlaylists" :key="pl.kind" class="home-playlist-tile">
              <button class="home-playlist-open" type="button" @click="openPlaylist(pl)">
                <span class="home-playlist-art">
                  <CoverThumb :limit="200" v-if="pl.cover_url" loading="lazy" :src="pl.cover_url" />
                  <Icon v-else name="queue" :size="22" />
                </span>
                <span class="home-playlist-copy">
                  <strong :title="pl.title">{{ pl.title }}</strong>
                  <small>{{ plural(pl.track_count, 'трек', 'трека', 'треков') }}</small>
                </span>
              </button>
              <button class="home-playlist-listen" type="button" :aria-label="`Слушать: ${pl.title}`" @click="playPlaylist(pl)">
                <Icon name="play" :size="16" />
              </button>
                            <HomePlaylistMenu :pl="pl" @play="playPlaylist" @rename="rename" @remove="removePlaylist" />
            </div>
          </div>
        </section>


        <div v-if="loading" class="home-loading" role="status" aria-label="Загрузка подборок"><q-spinner size="24px" color="primary" /></div>
      </div>
    </q-scroll-area>
  </q-page>
</template>

<script setup lang="ts">
function lightCover(event: PointerEvent) {
  if (document.documentElement.classList.contains('no-motion') || event.pointerType === 'touch' || !(event.target instanceof Element)) return;
  const card = event.target.closest<HTMLElement>('.home-card-art, .sleeve, .recent-grid > button');
  if (!card || (event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--light-x', `${event.clientX - box.x}px`);
  card.style.setProperty('--light-y', `${event.clientY - box.y}px`);
}
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { Notify } from "quasar";
import { api } from "@/api/client";
import type { DiscoveryAlbum, Playlist, Track, WheelItem } from "@/api/types";
import CoverThumb from '@/components/CoverThumb.vue';
import Icon from "@/components/Icon.vue";
import LibraryHint from "@/components/library/LibraryHint.vue";
import { useWorkspaceToolsStore } from "@/stores/workspaceTools";
import HomeWaveFeature from "@/components/home/HomeWaveFeature.vue";
import HomeSpotlight from "@/components/home/HomeSpotlight.vue";
import HomeQuickLaunch from "@/components/home/HomeQuickLaunch.vue";
import HomeDiscovery from "@/components/home/HomeDiscovery.vue";
import HomeShelf from "@/components/home/HomeShelf.vue";
import HomePlaylistMenu from "@/components/home/HomePlaylistMenu.vue";
import HomePlayingBadge from "@/components/home/HomePlayingBadge.vue";
import { beginAlbumCoverTransition, arriveHomeAlbumCoverTransition } from "@/lib/albumCoverTransition";
import { artistNames, formatDuration, plural } from "@/lib/format";
import { askConfirm, askText } from "@/lib/dialogs";
import { libraryCacheKeys, readCache, swr, writeCache } from "@/lib/cache";
import { useStatsStore } from "@/stores/stats";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";
import { musicTrackId } from "@/lib/musicClips";
import { phoneLayout } from "@/lib/phoneLayout";

const router = useRouter();
const tools = useWorkspaceToolsStore();
const player = usePlayerStore();
const library = useLibraryStore();
const stats = useStatsStore();
const knownArtists = computed(() => {
  const ids = new Set(stats.countedEvents.map(event => event.artistId));
  const names = new Set(library.likedAlbums.flatMap(album => (album.artists || "").toLowerCase().split(", ")).filter(Boolean));
  const liked = new Set(library.likedIds);
  for (const track of player.queue) {
    if (liked.has(musicTrackId(track.id) ?? track.id)) {
      for (const artist of track.artists) ids.add(artist.id);
    }
  }
  ids.delete("");
  return { ids, names };
});
function selectLeadReleases(albums: DiscoveryAlbum[]) {
  const { ids, names } = knownArtists.value;
  const familiar = (album: DiscoveryAlbum) => album.artists.some(artist =>
    ids.has(artist.id) || names.has(artist.name.toLowerCase()));
  return albums.filter(familiar).slice(0, 4);
}

const playlists = ref<Playlist[]>([]);
const wheel = ref<WheelItem[]>([]);
const loading = ref(true);

const visiblePlaylists = computed(() =>
  playlists.value.filter((pl) => !library.isHidden(pl.kind)),
);
const otherPlaylists = computed(() => visiblePlaylists.value.filter((pl) => !library.isPinned(pl.kind)));

const waves = computed(() =>
  wheel.value.filter((item) => item.kind === "wave"),
);
const picks = computed(() =>
  wheel.value.filter((item) => item.kind !== "wave"),
);

const auth = useAuthStore();
const accountUid = auth.profile?.uid;
const cacheKeys = libraryCacheKeys(accountUid);
const likedTracks = ref<Track[]>([]);
watch(() => auth.profile?.uid, (uid, _, onCleanup) => {
  likedTracks.value = [];
  if (!phoneLayout || !uid) return;
  let active = true;
  onCleanup(() => { active = false; });
  void swr<Track[]>(`home.discovery.${uid}.liked-tracks`, () => api.likedTracks(), {
    maxAge: 15 * 60 * 1000,
    onData: tracks => { if (active) likedTracks.value = tracks; },
  });
}, { immediate: true });

const favoriteArtists = computed(() => {
  const names = new Set<string>();
  if (!phoneLayout) return names;
  for (const album of library.likedAlbums) {
    for (const name of (album.artists || "").split(", ")) names.add(name.toLowerCase());
  }
  const likedIds = new Set(library.likedIds);
  for (const track of [...player.queue, ...likedTracks.value]) {
    if (likedIds.has(track.id)) {
      for (const artist of track.artists) names.add(artist.name.toLowerCase());
    }
  }
  return names;
});

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return "Доброй ночи";
  if (hour < 12) return "Доброе утро";
  if (hour < 18) return "Добрый день";
  return "Добрый вечер";
});

function openPlaylist(pl: Playlist) {
  void router.push(`/playlists/${pl.kind}`);
}

function openWave() {
  void router.push("/wave");
}

let disposed = false;
onBeforeUnmount(() => { disposed = true; });
function reserveSelection() {
  const valid = player.reservePlayback();
  const user = auth.profile?.uid;
  return () => !disposed && valid() && user === auth.profile?.uid;
}

async function playPlaylist(pl: Playlist) {
  const current = reserveSelection();
  try {
    const tracks =
      readCache<Track[]>(cacheKeys.tracks(pl.kind)) ??
      (await api.playlistTracks(pl.kind));
    if (!current()) return;
    if (!tracks.length) {
      Notify.create({ message: "Плейлист пуст" });
      return;
    }
    await player.playQueue(tracks, 0, { playlist: pl });
  } catch {
    if (current()) Notify.create({ message: "Не удалось загрузить плейлист" });
  }
}

async function playPick(item: WheelItem) {
  if (item.kind === "album") {
    const current = reserveSelection();
    try {
      const album = await api.album(item.id);
      if (!current()) return;
      if (!album.tracks.length) {
        Notify.create({ message: "В альбоме нет доступных треков" });
        return;
      }
      await player.playQueue(album.tracks, 0);
    } catch {
      if (current()) Notify.create({ message: "Не удалось загрузить альбом" });
    }
    return;
  }
  waveFrom(item);
}

function waveFrom(item: WheelItem) {
  const station =
    item.kind === "artist" ? `artist:${item.id}` : `album:${item.id}`;
  void player.startWave(station, item.name);
  void router.push("/wave");
}

function playWave(item: WheelItem) {
  void player.startWave(item.station || item.id, item.name, undefined, item.seeds);
  void router.push("/wave");
}

function openPick(item: WheelItem, event?: Event) {
  if (item.kind === "album") {
    const card = event?.currentTarget as HTMLElement | null;
    const cover = card?.closest('.home-card')?.querySelector<HTMLElement>('.home-card-art');
    beginAlbumCoverTransition(String(item.id), cover ?? null, 'album');
    void router.push(`/album/${item.id}`);
  }
  else if (item.kind === "artist") void router.push(`/artist/${item.id}`);
}

function syncCache() {
  writeCache(cacheKeys.playlists, playlists.value);
}

async function rename(pl: Playlist) {
  const next = await askText({
    title: "Переименовать плейлист",
    value: pl.title,
    placeholder: "Название плейлиста",
  });
  if (!next || next === pl.title) return;
  if (await library.renamePlaylist(pl.kind, next)) {
    pl.title = next;
    syncCache();
  }
}

async function removePlaylist(pl: Playlist) {
  const ok = await askConfirm({
    title: "Удалить плейлист?",
    message: `«${pl.title}» исчезнет из Яндекс Музыки.`,
    okLabel: "Удалить",
    danger: true,
  });
  if (!ok) return;
  if (await library.deletePlaylist(pl.kind)) {
    playlists.value = playlists.value.filter((item) => item.kind !== pl.kind);
    syncCache();
  }
}

onMounted(() => {
  playlists.value = readCache<Playlist[]>(cacheKeys.playlists) ?? [];
  wheel.value = readCache<WheelItem[]>(cacheKeys.wheel) ?? [];
  void nextTick(arriveHomeAlbumCoverTransition);
  loading.value = !playlists.value.length && !wheel.value.length;

  void Promise.all([
    swr<Playlist[]>(cacheKeys.playlists, () => library.requestPlaylists(), { onData: data => { playlists.value = data; } }),
    swr<WheelItem[]>(cacheKeys.wheel, () => api.wheel(), { onData: data => { wheel.value = data; } }),
  ]).finally(() => { loading.value = false; });
});
</script>
