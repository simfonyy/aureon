<template>
  <q-page class="scroll-page catalog-page album-page" :style="paletteStyle">
    <div v-if="loading" class="flex flex-center" style="height: 300px">
      <q-spinner size="26px" color="primary" />
    </div>
    <template v-else-if="album">
      <q-virtual-scroll
        :key="id"
        class="catalog-scroll track-virtual"
        :items="album.tracks"
        :virtual-scroll-item-size="rowSize"
        :virtual-scroll-slice-size="24"
      >
        <template #before>
          <header class="page-head catalog-record album-hero">
            <div ref="albumCover" class="cover head-cover album-cover">
              <img
                decoding="async"
                v-if="album.cover_url && !coverFailed"
                :src="album.cover_url"
                :alt="`Обложка альбома «${album.title}»`"
                @error="coverFailed = true"
              />
              <Icon v-else name="album" :size="42" class="faint" />
            </div>

            <div class="head-info">
              <div class="head-kind">Альбом<span v-if="album.year">{{ album.year }}</span></div>
              <h1 class="head-title" :style="{ '--title-units': album.title?.length || 1 }" :title="album.title">{{ album.title }}</h1>
              <div class="album-artists">
                <ArtistsLine :artists="album.artists" :limit="3" />
              </div>
              <div class="head-meta album-details">
                <span v-if="album.genre">{{ album.genre }}</span>
                <span>{{ plural(album.tracks.length, "трек", "трека", "треков") }}</span>
                <span v-if="duration">{{ duration }}</span>
              </div>

              <div class="head-actions">
                <button
                  class="btn-solid"
                  type="button"
                  :disabled="!album.tracks.length"
                  @click="playFrom(0)"
                >
                  <Icon name="play" :size="15" />
                  <span>Слушать</span>
                </button>

                <button class="btn" type="button" aria-label="Волна по альбому" title="Волна по альбому" @click="playAlbumWave">
                  <Icon name="wave" :size="15" />
                  <span>Волна</span>
                </button>

                <button
                  class="icon-btn"
                  type="button"
                  title="Перемешать"
                  :disabled="!album.tracks.length"
                  @click="shufflePlay"
                >
                  <Icon name="shuffle" :size="18" />
                </button>

                <button
                  class="icon-btn"
                  :class="{ on: albumLiked }"
                  type="button"
                  :title="
                    albumLiked
                      ? 'Убрать альбом из коллекции'
                      : 'Сохранить альбом в коллекцию'
                  "
                  :aria-label="albumLiked ? 'Убрать альбом из коллекции' : 'Сохранить альбом в коллекцию'"
                  @click="toggleAlbumLike"
                >
                  <Icon
                    :name="albumLiked ? 'heartFilled' : 'heart'"
                    :size="18"
                  />
                </button>

                <button class="icon-btn" type="button" title="Ещё" aria-label="Действия с альбомом">
                  <Icon name="moreH" :size="18" />
                  <q-menu class="menu" anchor="bottom left" self="top left">
                    <div class="menu-body" style="min-width: 226px">
                      <div
                        class="menu-item"
                        :class="{ disabled: !album.tracks.length }"
                        v-close-popup
                        @click="enqueueAll"
                      >
                        <Icon name="addQueue" :size="17" />
                        <span>Добавить в конец очереди</span>
                      </div>
                      <div
                        class="menu-item"
                        :class="{ disabled: !album.tracks.length }"
                      >
                        <Icon name="playlistAdd" :size="17" />
                        <span>Перенести все треки в плейлист</span>
                        <Icon name="chevronRight" :size="15" class="faint" />
                        <q-menu class="menu" anchor="top end" self="top start">
                          <div class="menu-body" style="min-width: 200px">
                            <div
                              v-if="!library.playlists.length"
                              class="menu-item disabled"
                            >
                              <span>Нет плейлистов</span>
                            </div>
                            <div
                              v-for="playlist in library.playlists"
                              :key="playlist.kind"
                              class="menu-item"
                              v-close-popup
                              @click="moveAllTo(playlist.kind)"
                            >
                              <div class="cover menu-cover">
                                <img
                                  v-if="playlist.cover_url"
                                  :src="playlist.cover_url"
                                  loading="lazy"
                                  decoding="async"
                                />
                                <Icon
                                  v-else
                                  name="queue"
                                  :size="14"
                                  class="faint"
                                />
                              </div>
                              <span class="ellipsis">{{ playlist.title }}</span>
                            </div>
                          </div>
                        </q-menu>
                      </div>

                      <div class="menu-sep" />

                      <div
                        class="menu-item"
                        :class="{ disabled: !firstArtistId }"
                        v-close-popup
                        @click="openArtist"
                      >
                        <Icon name="artist" :size="17" />
                        <span>Перейти к исполнителю</span>
                      </div>
                    </div>
                  </q-menu>
                </button>
              </div>
            </div>
          </header>
          <p v-if="!album.tracks.length" class="dim t-13">В альбоме нет доступных треков</p>
        </template>
        <template #default="{ item, index }">
          <TrackRow
            :key="item.id + '-' + index"
            :track="item"
            :index="index"
            :show-cover="false"
            :show-album="false"
            :selectable="true"
            :selected="selectedSet.has(item.id)"
            @play="playFrom(index)"
            @toggle-select="toggleRow(item.id, $event)"
          />
        </template>
      </q-virtual-scroll>

      <div v-if="selectedIds.length" class="select-float">
        <button
          class="track-check-box"
          :class="{ on: allSelected }"
          type="button"
          title="Выбрать все"
          @click="toggleSelectAll"
        >
          <Icon v-if="allSelected" name="check" :size="13" />
        </button>

        <div class="select-bar-count t-12 w-600">
          {{ plural(selectedIds.length, "трек", "трека", "треков") }}
        </div>

        <div class="select-bar-actions">
          <button
            class="btn"
            type="button"
            :disabled="!selectedIds.length"
            @click="playSelected"
          >
            <Icon name="play" :size="14" />
            <span>Слушать</span>
          </button>

          <button
            class="btn"
            type="button"
            :disabled="!selectedIds.length"
            @click="enqueueSelected"
          >
            <Icon name="addQueue" :size="14" />
            <span>В очередь</span>
          </button>

          <button class="btn" type="button" :disabled="!selectedIds.length">
            <Icon name="playlistAdd" :size="14" />
            <span>В плейлист</span>
            <q-menu class="menu" anchor="bottom start" self="top start">
              <div class="menu-body">
                <div
                  v-if="!library.playlists.length"
                  class="menu-item disabled"
                >
                  <span>Нет плейлистов</span>
                </div>
                <div
                  v-for="playlist in library.playlists"
                  :key="playlist.kind"
                  class="menu-item"
                  v-close-popup
                  @click="addSelectedTo(playlist.kind)"
                >
                  <div class="cover menu-cover">
                    <img
                      v-if="playlist.cover_url"
                      :src="playlist.cover_url"
                      loading="lazy"
                      decoding="async"
                    />
                    <Icon v-else name="queue" :size="14" class="faint" />
                  </div>
                  <span class="ellipsis">{{ playlist.title }}</span>
                </div>
              </div>
            </q-menu>
          </button>

          <button
            class="icon-btn icon-sm"
            type="button"
            title="Снять выделение"
            @click="clearSelection"
          >
            <Icon name="close" :size="15" />
          </button>
        </div>
      </div>
    </template>
    <div v-else class="catalog-scroll dim t-13">Не удалось загрузить альбом</div>
  </q-page>
</template>

<script setup lang="ts">
import { trackRowHeight } from '@/lib/trackMetrics';
import { phoneLayout } from '@/lib/phoneLayout';
import ArtistsLine from "@/components/ArtistsLine.vue";
import Icon from "@/components/Icon.vue";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { Notify } from "quasar";
import { onBeforeRouteLeave, useRouter } from "vue-router";
import { useUiStore } from "@/stores/ui/index";
import TrackRow from "@/components/TrackRow.vue";
import { api } from "@/api/client";
import type { AlbumPage } from "@/api/types";
import { plural } from "@/lib/format";
import { readCache, swr } from "@/lib/cache";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";
import { beginAlbumCoverTransition, finishAlbumCoverTransition, cancelAlbumCoverTransition } from '@/lib/albumCoverTransition';
import { useCoverPalette } from '@/composables/useCoverPalette';

const props = defineProps<{ id: string }>();

const router = useRouter();
const player = usePlayerStore();
const library = useLibraryStore();
const ui = useUiStore();
const rowSize = computed(() => trackRowHeight(ui.settings.density, phoneLayout));

const album = ref<AlbumPage | null>(null);
const loading = ref(false);
const selectedIds = ref<string[]>([]);
const selectedSet = computed(() => new Set(selectedIds.value));
const duration = computed(() => {
  const ms = album.value?.tracks.reduce((total, track) => total + (track.duration_ms || 0), 0);
  if (!ms) return "";
  const minutes = Math.max(1, Math.round(ms / 60000));
  return minutes < 60 ? `${minutes} мин` : `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
});
const lastPicked = ref<string | null>(null);
const coverFailed = ref(false);
const { style: paletteStyle } = useCoverPalette(() => coverFailed.value ? null : album.value?.cover_url);
const albumCover = ref<HTMLElement | null>(null);
watch(() => album.value?.cover_url, () => { coverFailed.value = false; });
watch([albumCover, loading, coverFailed], async () => {
  await nextTick();
  if (!loading.value && album.value?.cover_url && !coverFailed.value) finishAlbumCoverTransition(props.id, albumCover.value);
}, { flush: 'post' });
onBeforeRouteLeave(to => {
  if (to.path === '/' && album.value?.cover_url && !coverFailed.value) beginAlbumCoverTransition(props.id, albumCover.value, 'home');
  else cancelAlbumCoverTransition();
});

const albumLiked = computed(() => library.albumLiked(props.id));

const allSelected = computed(() => {
  const tracks = album.value?.tracks || [];
  return (
    tracks.length > 0 &&
    tracks.every((track) => selectedSet.value.has(track.id))
  );
});

const selectedTracks = computed(() =>
  (album.value?.tracks || []).filter((track) =>
    selectedSet.value.has(track.id),
  ),
);

function toggleAlbumLike() {
  if (album.value) library.toggleAlbumLike(album.value);
}

function clearSelection() {
  selectedIds.value = [];
  lastPicked.value = null;
}

function toggleRow(id: string, event?: MouseEvent) {
  const ids = (album.value?.tracks || []).map((track) => track.id);

  if (event?.shiftKey && lastPicked.value) {
    const from = ids.indexOf(lastPicked.value);
    const to = ids.indexOf(id);
    if (from >= 0 && to >= 0) {
      const range = ids.slice(Math.min(from, to), Math.max(from, to) + 1);
      selectedIds.value = [...new Set([...selectedIds.value, ...range])];
      return;
    }
  }

  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((item) => item !== id)
    : [...selectedIds.value, id];
  lastPicked.value = id;
}

function toggleSelectAll() {
  selectedIds.value = allSelected.value
    ? []
    : (album.value?.tracks || []).map((track) => track.id);
}

function playSelected() {
  const list = selectedTracks.value;
  if (list.length) void player.playQueue(list, 0);
}

function enqueueSelected() {
  const list = selectedTracks.value;
  if (!list.length) return;
  list.forEach((track) => player.enqueue(track));
  Notify.create({ message: `В очередь добавлено: ${list.length}` });
}

async function addSelectedTo(kind: number | string) {
  const list = selectedTracks.value;
  if (!list.length) return;
  await library.addTracksToPlaylist(Number(kind), list);
}

async function moveAllTo(kind: number | string) {
  const tracks = album.value?.tracks || [];
  if (!tracks.length) return;
  await library.addTracksToPlaylist(Number(kind), tracks);
}

function playFrom(i: number) {
  const tracks = album.value?.tracks || [];
  if (!tracks.length) return;
  void player.playQueue(tracks, i);
}

const firstArtistId = computed(() => album.value?.artists?.[0]?.id ?? "");

function enqueueAll() {
  const tracks = album.value?.tracks || [];
  if (!tracks.length) return;
  tracks.forEach((track) => player.enqueue(track));
  Notify.create({ message: `В очередь добавлено: ${tracks.length}` });
}

function playAlbumWave() {
  void player.startWave(`album:${props.id}`, album.value?.title);
  void router.push("/wave");
}

function openArtist() {
  if (firstArtistId.value) void router.push(`/artist/${firstArtistId.value}`);
}

function shufflePlay() {
  const tracks = album.value?.tracks || [];
  if (!tracks.length) return;
  void player.playQueue(tracks, 0).then(() => {
    if (!player.shuffle) player.toggleShuffle();
  });
}

async function load() {
  const id = props.id;
  const key = `album.${id}`;
  clearSelection();
  const cached = readCache<AlbumPage>(key);
  album.value = cached ?? null;
  loading.value = !cached;

  await swr<AlbumPage>(key, () => api.album(id), {
    onData: (data) => {
      if (props.id === id) album.value = data;
    },
    onSettled: () => {
      if (props.id === id) loading.value = false;
    },
  });
}

watch(() => props.id, load);
onMounted(load);
</script>
