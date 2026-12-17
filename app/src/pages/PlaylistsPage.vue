<template>
  <q-page class="scroll-page collection-page">
    <q-scroll-area class="scroll-page-area">
      <div class="scroll-page-inner collection-content">
        <CatalogHeader title="Коллекция">
          <button v-if="tab !== 'Плейлисты' || ordered.length || hiddenOrdered.length || loading || playlistError" class="btn-solid" type="button" @click="createPlaylist">
            <Icon name="plus" :size="16" /> Новый плейлист
          </button>
        </CatalogHeader>

        <section v-if="pins.artists.length && tab !== 'Артисты'" class="collection-pins">
          <h2 class="h2">Закреплённые артисты</h2>
          <div class="collection-pinned-list">
            <router-link v-for="artist in pins.artists" :key="artist.id" :to="'/artist/' + artist.id">
              <img v-if="artist.cover_url" :src="artist.cover_url" loading="lazy" decoding="async" alt="" />
              <Icon v-else name="person" :size="22" />
              <span class="ellipsis">{{ artist.name }}</span>
            </router-link>
          </div>
        </section>

        <nav class="collection-tabs" aria-label="Разделы коллекции">
          <button v-for="item in tabs" :key="item" type="button" :aria-pressed="tab === item" @click="tab = item">
            {{ item }}<span v-if="counts[item] != null">{{ counts[item] }}</span>
          </button>
        </nav>
        <section v-if="tab === 'Артисты'" class="collection-artist-list">
          <template v-if="pins.artists.length">
            <router-link v-for="artist in pins.artists" :key="artist.id" :to="'/artist/' + artist.id">
              <span class="cover round"><img v-if="artist.cover_url" :src="artist.cover_url" loading="lazy" decoding="async" alt="" /><Icon v-else name="person" :size="28" /></span>
              <span class="ellipsis"><Icon name="pin" :size="13" /> {{ artist.name }}</span>
            </router-link>
          </template>
          <q-spinner v-if="artistsLoading" size="22px" />
          <button v-else-if="artistsError" type="button" class="btn" @click="loadArtists">Обновить список артистов</button>
          <LibraryHint v-else-if="!favorites.length && !pins.artists.length" icon="person" heading="Здесь будут твои артисты"
            description="Закрепи исполнителя на его странице, чтобы он всегда был под рукой.">
            <router-link class="btn" to="/search">Найти артиста</router-link>
          </LibraryHint>
          <router-link v-for="artist in unpinnedArtists" :key="artist.id" :to="'/artist/' + artist.id">
            <span class="cover round"><img v-if="artist.cover_url" :src="artist.cover_url" loading="lazy" decoding="async" alt="" /><Icon v-else name="person" :size="28" /></span>
            <span class="ellipsis">{{ artist.name }}</span>
          </router-link>
        </section>
        <div v-else-if="loading && tab === 'Плейлисты'" class="q-mt-xl">
          <q-spinner size="24px" color="primary" />
        </div>

        <div v-else class="collection-shelf">
          <div v-for="pl in (tab === 'Плейлисты' ? ordered : [])" :key="pl.kind" class="col-auto">
            <div
              class="card"
              tabindex="0"
              @keydown.enter.self="router.push(`/playlists/${pl.kind}`)"
              @click="router.push(`/playlists/${pl.kind}`)"
            >
              <div
                class="cover card-cover"
                style="width: 100%; aspect-ratio: 1"
              >
                <img
                  loading="lazy"
                  decoding="async"
                  v-if="pl.cover_url"
                  :src="pl.cover_url"
                />
                <Icon v-else name="queue" :size="26" class="faint" />
                <button
                  class="card-play"
                  type="button"
                  title="Слушать плейлист"
                  @click.stop="playPlaylist(pl)"
                >
                  <Icon name="play" :size="18" />
                </button>
              </div>
              <div class="row items-center no-wrap q-mt-sm" style="gap: 6px">
                <div class="col t-13 w-600 ellipsis">{{ pl.title }}</div>
                <div
                  class="icon-btn icon-xs card-pin"
                  :class="{ on: library.isPinned(pl.kind) }"
                  @click.stop="library.togglePin(pl.kind)"
                >
                  <Icon
                    :name="library.isPinned(pl.kind) ? 'pinOff' : 'pin'"
                    :size="14"
                  />
                  <q-tooltip>{{
                    library.isPinned(pl.kind) ? "Открепить" : "Закрепить"
                  }}</q-tooltip>
                </div>
              </div>
              <div class="faint t-11">
                {{ plural(pl.track_count, "трек", "трека", "треков") }}
              </div>

              <q-menu context-menu touch-position class="menu">
                <div class="menu-body" style="min-width: 196px">
                  <div
                    class="menu-item"
                    v-close-popup
                    @click="library.togglePin(pl.kind)"
                  >
                    <Icon
                      :name="library.isPinned(pl.kind) ? 'pinOff' : 'pin'"
                      :size="17"
                    />
                    <span>{{
                      library.isPinned(pl.kind) ? "Открепить" : "Закрепить"
                    }}</span>
                  </div>
                  <div
                    class="menu-item"
                    v-close-popup
                    @click="router.push(`/playlists/${pl.kind}`)"
                  >
                    <Icon name="queue" :size="17" />
                    <span>Открыть плейлист</span>
                  </div>
                  <div class="menu-sep" />
                  <div class="menu-item" v-close-popup @click="rename(pl)">
                    <Icon name="name" :size="17" />
                    <span>Переименовать</span>
                  </div>
                  <div class="menu-item" v-close-popup @click="share(pl, true)">
                    <Icon name="share" :size="17" />
                    <span>Сделать публичным</span>
                  </div>
                  <div
                    class="menu-item"
                    v-close-popup
                    @click="share(pl, false)"
                  >
                    <Icon name="person" :size="17" />
                    <span>Сделать личным</span>
                  </div>
                  <div class="menu-sep" />
                  <div
                    class="menu-item"
                    v-close-popup
                    @click="library.toggleHidden(pl.kind)"
                  >
                    <Icon
                      :name="library.isHidden(pl.kind) ? 'eye' : 'eyeOff'"
                      :size="17"
                    />
                    <span>{{
                      library.isHidden(pl.kind)
                        ? "Вернуть в коллекцию"
                        : "Скрыть плейлист"
                    }}</span>
                  </div>
                  <div class="menu-item" v-close-popup @click="clearTracks(pl)">
                    <Icon name="filter" :size="17" />
                    <span>Очистить треки</span>
                  </div>
                  <div
                    class="menu-item danger"
                    v-close-popup
                    @click="removePlaylist(pl)"
                  >
                    <Icon name="trash" :size="17" />
                    <span>Удалить плейлист</span>
                  </div>
                </div>
              </q-menu>
            </div>
          </div>

          <div
            v-for="al in (tab === 'Альбомы' ? likedAlbums : [])"
            :key="`album-${al.id}`"
            class="col-auto"
          >
            <div
              class="card"
              tabindex="0"
              @keydown.enter.self="router.push(`/album/${al.id}`)"
              @click="router.push(`/album/${al.id}`)"
            >
              <div class="cover" style="width: 100%; aspect-ratio: 1">
                <img
                  loading="lazy"
                  decoding="async"
                  v-if="al.cover_url"
                  :src="al.cover_url"
                />
                <Icon v-else name="album" :size="26" class="faint" />
              </div>
              <div class="row items-center no-wrap q-mt-sm" style="gap: 6px">
                <div class="col t-13 w-600 ellipsis">{{ al.title }}</div>
                <div
                  class="icon-btn icon-xs card-pin on"
                  @click.stop="library.removeAlbumLike(al.id)"
                >
                  <Icon name="heartFilled" :size="14" />
                  <q-tooltip>Убрать из коллекции</q-tooltip>
                </div>
              </div>
              <div class="faint t-11 ellipsis">{{ al.artists }}</div>

              <q-menu context-menu touch-position class="menu">
                <div class="menu-body" style="min-width: 196px">
                  <div
                    class="menu-item"
                    v-close-popup
                    @click="router.push(`/album/${al.id}`)"
                  >
                    <Icon name="album" :size="17" />
                    <span>Открыть альбом</span>
                  </div>
                  <div
                    class="menu-item danger"
                    v-close-popup
                    @click="library.removeAlbumLike(al.id)"
                  >
                    <Icon name="heartOff" :size="17" />
                    <span>Убрать из коллекции</span>
                  </div>
                </div>
              </q-menu>
            </div>
          </div>

          <LibraryHint v-if="tab === 'Плейлисты' && playlistError && !ordered.length" icon="repeat" heading="Плейлисты не загрузились">
            <button class="btn" type="button" @click="loadPlaylists">Повторить</button>
          </LibraryHint>
          <LibraryHint v-else-if="tab === 'Плейлисты' && !ordered.length && !hiddenOrdered.length" icon="queue"
            heading="Первый плейлист" description="Собери треки из любимых или из текущей очереди.">
            <button class="btn" type="button" @click="createPlaylist"><Icon name="plus" :size="15" /> Создать плейлист</button>
          </LibraryHint>
          <LibraryHint v-else-if="tab === 'Альбомы' && !likedAlbums.length" icon="album"
            heading="Здесь будут любимые альбомы" description="Открой альбом и нажми на сердечко.">
            <router-link class="btn" to="/search">Найти альбом</router-link>
          </LibraryHint>
        </div>

        <template v-if="tab === 'Плейлисты' && hiddenOrdered.length">
          <div class="row items-center no-wrap q-mt-xl">
            <div class="h2 col">Скрытые</div>
            <button type="button" class="btn" @click="showHidden = !showHidden">
              {{
                showHidden ? "Свернуть" : `Показать (${hiddenOrdered.length})`
              }}
            </button>
          </div>

          <div v-if="showHidden" class="collection-shelf q-mt-sm">
            <div
              v-for="pl in hiddenOrdered"
              :key="`hidden-${pl.kind}`"
              class="col-auto"
            >
              <div class="card playlist-hidden-card">
                <div
                  class="cover card-cover"
                  @click="router.push(`/playlists/${pl.kind}`)"
                >
                  <img
                    v-if="pl.cover_url"
                    :src="pl.cover_url"
                    loading="lazy"
                    decoding="async"
                  />
                  <Icon v-else name="queue" :size="26" class="faint" />
                </div>

                <div class="row items-center no-wrap q-mt-sm">
                  <div class="t-13 w-500 ellipsis col">{{ pl.title }}</div>
                  <button
                    type="button"
                    class="icon-btn icon-xs"
                    title="Вернуть в коллекцию"
                    @click="library.toggleHidden(pl.kind)"
                  >
                    <Icon name="eye" :size="15" />
                  </button>
                </div>
                <div class="faint t-11">
                  {{ plural(pl.track_count, "трек", "трека", "треков") }}
                </div>

                <q-menu context-menu touch-position class="menu">
                  <div class="menu-body" style="min-width: 196px">
                    <div
                      class="menu-item"
                      v-close-popup
                      @click="library.toggleHidden(pl.kind)"
                    >
                      <Icon name="eye" :size="17" />
                      <span>Вернуть в коллекцию</span>
                    </div>
                    <div
                      class="menu-item"
                      v-close-popup
                      @click="router.push(`/playlists/${pl.kind}`)"
                    >
                      <Icon name="queue" :size="17" />
                      <span>Открыть плейлист</span>
                    </div>
                    <div class="menu-sep" />
                    <div
                      class="menu-item danger"
                      v-close-popup
                      @click="removePlaylist(pl)"
                    >
                      <Icon name="trash" :size="17" />
                      <span>Удалить плейлист</span>
                    </div>
                  </div>
                </q-menu>
              </div>
            </div>
          </div>
        </template>
      </div>
    </q-scroll-area>
  </q-page>
</template>

<script setup lang="ts">
import LibraryHint from "@/components/library/LibraryHint.vue";
import CatalogHeader from "@/components/library/CatalogHeader.vue";
import Icon from "@/components/Icon.vue";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { api } from "@/api/client";
import type { Artist, Playlist, Track } from "@/api/types";
import { plural } from "@/lib/format";
import { libraryCacheKeys, readCache, swr, writeCache } from "@/lib/cache";
import { askConfirm, askText } from "@/lib/dialogs";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";

import { useArtistPins } from "@/stores/artistPins";
import { useAuthStore } from "@/stores/auth";

const pins = useArtistPins();
const auth = useAuthStore();
const accountUid = auth.profile?.uid;
const cacheKeys = libraryCacheKeys(accountUid);
const tabs = ["Плейлисты", "Альбомы", "Артисты"] as const;
const tab = ref<typeof tabs[number]>("Плейлисты");
const favorites = ref<Artist[]>([]);
const artistsLoading = ref(false);
const artistsError = ref(false);
let artistsRequest = 0;

async function loadArtists() {
  const request = ++artistsRequest;
  favorites.value = [];
  artistsError.value = false;
  artistsLoading.value = tab.value === "Артисты" && Boolean(auth.profile);
  if (!artistsLoading.value) return;
  try {
    const rows = await api.likedArtists();
    if (request === artistsRequest) favorites.value = rows;
  } catch {
    if (request === artistsRequest) artistsError.value = true;
  } finally {
    if (request === artistsRequest) artistsLoading.value = false;
  }
}
watch([tab, () => auth.profile?.uid], loadArtists);

const router = useRouter();
const library = useLibraryStore();
const player = usePlayerStore();
const playlists = ref<Playlist[]>([]);
const loading = ref(false);

const likedAlbums = computed(() => library.sortedLikedAlbums);

const showHidden = ref(false);

const sorted = computed(() => {
  const ranks = new Map(library.pinned.map((kind, i) => [kind, i]));
  const rank = (kind: number) => ranks.get(Number(kind)) ?? ranks.size;
  return [...playlists.value].sort((a, b) => rank(a.kind) - rank(b.kind));
});

const ordered = computed(() =>
  sorted.value.filter((pl) => !library.isHidden(pl.kind)),
);

const hiddenOrdered = computed(() =>
  sorted.value.filter((pl) => library.isHidden(pl.kind)),
);

const unpinnedArtists = computed(() => {
  const keys = new Set(pins.artists.map(artist => artist.id));
  return favorites.value.filter(artist => !keys.has(artist.id));
});

const counts = computed(() => ({
  Плейлисты: loading.value ? null : ordered.value.length,
  Альбомы: likedAlbums.value.length,
  Артисты: tab.value === "Артисты" && !artistsLoading.value && !artistsError.value
    ? unpinnedArtists.value.length + pins.artists.length : null,
}));

function syncFromStore() {
  playlists.value = [...library.playlists];
  writeCache(cacheKeys.playlists, playlists.value);
}

async function playPlaylist(pl: Playlist) {
  const key = cacheKeys.tracks(pl.kind);
  let list = readCache<Track[]>(key) ?? [];
  if (!list.length) {
    list = await api.playlistTracks(pl.kind).catch(() => [] as Track[]);
    if (list.length) writeCache(key, list);
  }
  if (!list.length) return;
  void player.playQueue(list, 0, { playlist: pl });
}

async function createPlaylist() {
  const title = await askText({
    title: "Новый плейлист",
    placeholder: "Название плейлиста",
    okLabel: "Создать",
  });
  if (!title) return;
  const created = await library.createPlaylist(title);
  if (created) syncFromStore();
}

async function rename(pl: Playlist) {
  const title = await askText({
    title: "Переименовать",
    value: pl.title,
    placeholder: "Название плейлиста",
  });
  if (!title || title === pl.title) return;
  if (await library.renamePlaylist(pl.kind, title)) {
    pl.title = title;
    syncFromStore();
  }
}

function share(pl: Playlist, isPublic: boolean) {
  void library.setPlaylistPublic(pl.kind, isPublic);
}

async function clearTracks(pl: Playlist) {
  const ok = await askConfirm({
    title: "Очистить плейлист?",
    message: `Из «${pl.title}» будут убраны все треки.`,
    okLabel: "Очистить",
    danger: true,
  });
  if (!ok) return;
  if (await library.clearPlaylist(pl.kind)) {
    pl.track_count = 0;
    syncFromStore();
  }
}

async function removePlaylist(pl: Playlist) {
  const ok = await askConfirm({
    title: "Удалить плейлист?",
    message: `«${pl.title}» будет удалён безвозвратно.`,
    okLabel: "Удалить",
    danger: true,
  });
  if (!ok) return;
  if (await library.deletePlaylist(pl.kind)) {
    playlists.value = playlists.value.filter((item) => item.kind !== pl.kind);
    writeCache(cacheKeys.playlists, playlists.value);
  }
}

const playlistError = ref(false);
function loadPlaylists() {
  playlistError.value = false;
  playlists.value = readCache<Playlist[]>(cacheKeys.playlists) ?? [];
  loading.value = !playlists.value.length;

  void swr<Playlist[]>(cacheKeys.playlists, () => library.requestPlaylists(), {
    onData: (data) => {
      playlists.value = data;
      if (accountUid === auth.profile?.uid) library.playlists = data;
    },
    onError: () => { playlistError.value = true; },
    onSettled: () => {
      loading.value = false;
    },
  });
}
onMounted(loadPlaylists);
</script>

<style scoped>
.collection-page { height: calc(100vh - 41px - var(--player-height, 78px)); }
.collection-content { padding: clamp(16px, 4vh, 36px) var(--page-padding, 40px) 42px; }
.collection-tabs {
  display: flex;
  align-items: center;
  gap: clamp(18px, 3vw, 32px);
  margin: 15px 0 23px;
  border-bottom: 1px solid var(--line);
  overflow-x: auto;
  scrollbar-width: none;
}
.collection-tabs button {
  flex: none;
  display: flex;
  padding: 9px 0 12px;
  align-items: baseline;
  gap: 6px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  font: 600 .96rem/1.2 var(--font-creative);
  letter-spacing: -.025em;
  color: var(--fg-dim);
  cursor: pointer;
}
.collection-tabs button span { font-weight: 500; font-size: .74rem; font-variant-numeric: tabular-nums; opacity: .7; }
.collection-tabs button:hover { color: var(--fg); }
.collection-tabs button[aria-pressed="true"] { color: var(--fg); border-color: var(--accent); }
.collection-shelf, .collection-artist-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--card-size, 150px)), 1fr));
  gap: 24px 20px;
}
.collection-shelf > *, .collection-artist-list > * { min-width: 0; }
.collection-shelf .card { width: 100%; }
.collection-shelf .card .cover { width: 100%; aspect-ratio: 1; }
.collection-shelf .card:focus-within .card-play { opacity: 1; transform: none; }
.collection-shelf .card > .faint { color: var(--fg-dim); }
.collection-shelf > .dim, .collection-artist-list > p { grid-column: 1 / -1; padding: 8px 0; }
.collection-pins { margin-bottom: 22px; }
.collection-pins h2 { margin: 0 0 12px; }
.collection-pinned-list { display: flex; gap: 18px; overflow-x: auto; padding-bottom: 3px; }
.collection-pinned-list a, .collection-artist-list a {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--fg);
  text-decoration: none;
  font-weight: 570;
  font-size: .85rem;
}
.collection-pinned-list a { flex: none; max-width: min(190px, 80%); }
.collection-pinned-list img { width: 46px; height: 46px; border-radius: 50%; object-fit: cover; }
.collection-artist-list a { flex-direction: column; }
.collection-artist-list .cover { width: 92%; aspect-ratio: 1; }
.collection-artist-list a > span { max-width: 100%; }
.collection-artist-list a svg { color: var(--accent); vertical-align: middle; }
.collection-pinned-list a:hover, .collection-artist-list a:hover { color: var(--accent); }
.playlist-hidden-card { opacity: .7; }
.playlist-hidden-card:hover { opacity: 1; }
@media (prefers-reduced-motion: no-preference) {
  .collection-artist-list .cover, .collection-tabs button, .playlist-hidden-card { transition: opacity .15s ease, color .14s ease, border-color .14s ease, scale .17s ease-out; }
  .collection-artist-list a:hover .cover { scale: 1.025; }
}
@media (max-width: 600px) {
  .collection-shelf, .collection-artist-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 14px; }
  .collection-tabs button { font-size: .81rem; }
  .collection-tabs { gap: 17px; }
  .collection-shelf .card-pin, .collection-shelf .card-play { opacity: 1; transform: none; }
}
</style>
