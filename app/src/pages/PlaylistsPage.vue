<template>
  <q-page class="scroll-page">
    <q-scroll-area class="scroll-page-area">
      <div class="scroll-page-inner">
        <header class="collection-heading">
          <h1>Коллекция</h1>
          <div class="col" />
          <button class="btn-solid" type="button" @click="createPlaylist">
            <Icon name="plus" :size="15" />
            <span>Новый плейлист</span>
          </button>
        </header>

        <section v-if="pins.artists.length" class="collection-pins">
          <h2 class="h2">Закреплённые артисты</h2>
          <div class="collection-artist-list">
            <router-link v-for="artist in pins.artists" :key="artist.id" :to="'/artist/' + artist.id">
              <img v-if="artist.cover_url" :src="artist.cover_url" alt="" />
              <Icon v-else name="person" :size="22" />
              <span>{{ artist.name }}</span>
            </router-link>
          </div>
        </section>

        <nav class="collection-tabs" aria-label="Разделы коллекции">
          <button v-for="item in tabs" :key="item" type="button" :aria-pressed="tab === item" @click="tab = item">{{ item }}</button>
        </nav>
        <LikedPage v-if="tab === 'Треки'" embedded />
        <section v-else-if="tab === 'Артисты'" class="collection-artist-list">
          <q-spinner v-if="artistsLoading" size="22px" />
          <button v-else-if="artistsError" type="button" class="btn" @click="loadArtists">Обновить список артистов</button>
          <p v-else-if="!favorites.length" class="dim">Пока нет любимых артистов</p>
          <router-link v-for="artist in favorites" :key="artist.id" :to="'/artist/' + artist.id">
            <img v-if="artist.cover_url" :src="artist.cover_url" alt="" loading="lazy" />
            <Icon v-else name="person" :size="22" />
            <span>{{ artist.name }}</span>
          </router-link>
        </section>
        <div v-else-if="loading && tab === 'Плейлисты'" class="q-mt-xl">
          <q-spinner size="24px" color="primary" />
        </div>

        <div v-else class="collection-shelf">
          <div v-for="pl in (tab === 'Плейлисты' ? ordered : [])" :key="pl.kind" class="col-auto">
            <div
              class="card"
              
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
                <div class="col t-13 w-500 ellipsis">{{ pl.title }}</div>
                <div
                  class="icon-btn xs card-pin"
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
                <div class="card-badge t-11">Альбом</div>
              </div>
              <div class="row items-center no-wrap q-mt-sm" style="gap: 6px">
                <div class="col t-13 w-500 ellipsis">{{ al.title }}</div>
                <div
                  class="icon-btn xs card-pin on"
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

          <div
            v-if="tab === 'Плейлисты' ? !ordered.length : !likedAlbums.length"
            class="dim t-13 q-pa-md"
          >
            {{ tab === 'Плейлисты' ? "Пока нет плейлистов" : "Пока нет любимых альбомов" }}
          </div>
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

          <div v-if="showHidden" class="row q-col-gutter-md q-mt-sm">
            <div
              v-for="pl in hiddenOrdered"
              :key="`hidden-${pl.kind}`"
              class="col-auto"
            >
              <div class="card playlist-hidden-card" >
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
                    class="icon-btn xs"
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
import Icon from "@/components/Icon.vue";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { api } from "@/api/client";
import type { Artist, Playlist, Track } from "@/api/types";
import { plural } from "@/lib/format";
import { readCache, swr, writeCache } from "@/lib/cache";
import { askConfirm, askText } from "@/lib/dialogs";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";

import LikedPage from "@/pages/LikedPage.vue";
import { useArtistPins } from "@/stores/artistPins";
import { useAuthStore } from "@/stores/auth";

const pins = useArtistPins();
const auth = useAuthStore();
const tabs = ["Треки", "Альбомы", "Артисты", "Плейлисты"] as const;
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
  const rank = (kind: number) => {
    const at = library.pinned.indexOf(Number(kind));
    return at === -1 ? library.pinned.length + 1 : at;
  };
  return [...playlists.value].sort((a, b) => rank(a.kind) - rank(b.kind));
});

const ordered = computed(() =>
  sorted.value.filter((pl) => !library.isHidden(pl.kind)),
);

const hiddenOrdered = computed(() =>
  sorted.value.filter((pl) => library.isHidden(pl.kind)),
);

function syncFromStore() {
  playlists.value = [...library.playlists];
  writeCache("home.playlists", playlists.value);
}

async function playPlaylist(pl: Playlist) {
  const key = `playlist.${pl.kind}`;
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
    writeCache("home.playlists", playlists.value);
  }
}

onMounted(() => {
  playlists.value = readCache<Playlist[]>("home.playlists") ?? [];
  loading.value = !playlists.value.length;

  void swr<Playlist[]>("home.playlists", () => api.playlists(), {
    onData: (data) => {
      playlists.value = data;
      library.playlists = data;
    },
    onSettled: () => {
      loading.value = false;
    },
  });
});
</script>

<style scoped>
.collection-heading { display:flex; align-items:center; gap:12px; padding:16px 0; }
.collection-heading h1 { margin:0; font-size:clamp(34px,5vw,62px); line-height:1.05; letter-spacing:-.05em; }
.collection-tabs { display:flex; flex-wrap:wrap; gap:4px 22px; margin:20px 0; border-bottom:1px solid var(--line); }
.collection-tabs button { padding:10px 0; border:0; border-bottom:2px solid transparent; background:transparent; font:inherit; color:var(--fg-dim); cursor:pointer; }
.collection-tabs button[aria-pressed="true"] { color:var(--fg); border-color:var(--accent); }
.collection-shelf { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(148px,100%),1fr)); gap:24px 16px; }
.collection-shelf > div { min-width:0; }
.collection-shelf .card { width:100%; }
.playlist-hidden-card { width:168px; }
.collection-pins { margin-top: 24px; }
.collection-pins h2 { margin: 0 0 10px; }
.collection-artist-list { display: flex; flex-wrap: wrap; gap: 10px; }
.collection-artist-list a { display: flex; gap: 10px; align-items: center; padding: 6px 14px 6px 6px; background: var(--surface); border-radius: 24px; color: var(--fg); text-decoration: none; }
.collection-artist-list img { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; }

.playlist-hidden-card {
  opacity: 0.66;
  transition: opacity 0.15s ease;
}

.playlist-hidden-card:hover {
  opacity: 1;
}
</style>
