<template>
  <q-page class="liked-page">
    <header class="favorites-header">
      <div class="favorites-art" :style="{ '--sleeves': covers.length || 1 }" aria-hidden="true">
        <div v-if="!covers.length" class="favorites-placeholder"><Icon name="heartFilled" :size="38" /></div>
        <div v-for="url in covers" :key="url" class="cover"><img :src="url" alt="" decoding="async" /></div>
      </div>
      <div class="favorites-intro">
        <h1>Мне нравится</h1>
        <p v-if="tracks.length">{{ plural(tracks.length, "трек", "трека", "треков") }}<template v-if="duration"> · {{ duration }}</template></p>
        <div class="favorites-actions">
          <button v-if="tracks.length" type="button" class="btn-solid" :disabled="!matches.length" @click="playFrom(0)">
            <Icon name="play" :size="16" /> Слушать
          </button>
          <button v-if="tracks.length" type="button" class="btn" title="Перемешать" aria-label="Перемешать" :disabled="!matches.length" @click="shufflePlay">
            <Icon name="shuffle" :size="16" /><span>Перемешать</span>
          </button>
          <router-link v-if="!tracks.length && !loading && !loadError" class="btn-solid" to="/search">
            <Icon name="search" :size="15" /> Найти музыку
          </router-link>
          <button type="button" class="icon-btn" title="Обновить" aria-label="Обновить" :disabled="refreshing" @click="refresh">
            <q-spinner v-if="refreshing" size="16px" />
            <Icon v-else name="repeat" :size="16" />
          </button>
        </div>
      </div>
      </header>
    <div v-if="loading" class="playlist-loading">
      <q-spinner size="24px" color="primary" />
    </div>

    <div v-else class="playlist-tracks-scroll">
      <div v-if="loadError" class="q-pa-sm" role="status">
        Не удалось обновить список. <button type="button" class="btn" @click="refresh">Повторить</button>
      </div>
      <div v-if="tracks.length" class="head-row liked-head-row">
        <label class="favorites-find">
          <Icon name="search" :size="16" />
          <input v-model="query" placeholder="Поиск в любимых" aria-label="Поиск в любимых" @keydown.esc="query = ''" />
        </label>
        <button v-if="query" type="button" class="icon-btn icon-xs" aria-label="Очистить поиск" @click="query = ''"><Icon name="close" :size="14" /></button>
        <span v-if="query" role="status">{{ matches.length }}</span>
        <div class="gt-sm favorites-album">Альбом</div>
        <Icon name="clock" :size="15" aria-label="Длительность" />
      </div>
      <q-virtual-scroll
        v-if="matches.length"
        ref="scroll"
        v-slot="{ item, index }"
        class="track-virtual"
        :items="matches"
        :virtual-scroll-item-size="rowSize"
        :virtual-scroll-slice-size="20"
      >
        <TrackRow
          :key="`${item.id}-${index}`"
          :track="item"
          :index="index"
          @play="playFrom(index)"
        />
      </q-virtual-scroll>

      <LibraryHint v-else-if="tracks.length" icon="search" heading="В любимых совпадений нет">
        <router-link class="btn" :to="{ path: '/search', query: { q: query.trim() } }">Искать во всей музыке</router-link>
        <button class="btn" type="button" @click="query = ''">Сбросить поиск</button>
      </LibraryHint>
      <div v-else-if="!loadError" class="favorites-guide">
        <Icon name="heart" :size="16" />
        <span>Нажми на сердечко рядом с треком, чтобы сохранить его здесь.</span>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import LibraryHint from "@/components/library/LibraryHint.vue";
import { trackRowHeight } from '@/lib/trackMetrics';
import { phoneLayout } from '@/lib/phoneLayout';
import { useUiStore } from '@/stores/ui/index';
import Icon from "@/components/Icon.vue";
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import type { QVirtualScroll } from "quasar";
import TrackRow from "@/components/TrackRow.vue";
import { api } from "@/api/client";
import type { Track } from "@/api/types";
import { artistNames, plural } from "@/lib/format";
import { readCache, swr } from "@/lib/cache";
import { usePlayerStore } from "@/stores/player/index";
import {useLibraryStore} from '@/stores/library';
import {useLibraryToolsStore} from '@/stores/libraryTools';
import {asTrack} from '@/lib/libraryTools/model';
import {convertFileSrc} from '@tauri-apps/api/core';

import { useAuthStore } from "@/stores/auth";

const player = usePlayerStore();
const ui = useUiStore();
const rowSize = computed(() => trackRowHeight(ui.settings.density, phoneLayout));
const auth = useAuthStore();
const remoteTracks = shallowRef<Track[]>([]);
const library = useLibraryStore();
const local = useLibraryToolsStore();
const query = ref("");
const scroll = ref<QVirtualScroll | null>(null);
const tracks = computed<Track[]>(() => {
  if (!local.entries.length) return remoteTracks.value;
  const liked = new Set(library.likedIds);
  const saved = local.entries.filter(row => liked.has(row.id)).map(row => asTrack(row, convertFileSrc));
  return saved.length ? saved.concat(remoteTracks.value) : remoteTracks.value;
});
const duration = computed(() => {
  const minutes = Math.round(tracks.value.reduce((sum, track) => sum + (track.duration_ms || 0), 0) / 60000);
  return [minutes >= 60 && Math.floor(minutes / 60) + " ч", minutes % 60 && minutes % 60 + " мин"].filter(Boolean).join(" ");
});
const labels = computed(() => tracks.value.map(track =>
  [track.title, artistNames(track.artists), track.album_title].join(" ").toLowerCase()
));
const matches = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return tracks.value;
  const text = labels.value;
  return tracks.value.filter((_, i) => words.every(word => text[i]?.includes(word)));
});
watch(query, () => scroll.value?.scrollTo(0, "start"), { flush: "post" });
const covers = computed(() => {
  const urls = new Set<string>();
  for (const track of tracks.value) {
    if (track.cover_url) urls.add(track.cover_url);
    if (urls.size === 3) break;
  }
  return [...urls];
});
const loading = ref(false);
const refreshing = ref(false);
const loadError = ref(false);

function playFrom(i: number) {
  if (matches.value.length) void player.playQueue(matches.value, i);
}

function shufflePlay() {
  if (!matches.value.length) return;
  const start = Math.floor(Math.random() * matches.value.length);
  void player.playQueue(matches.value, start).then(() => {
    if (!player.shuffle) player.toggleShuffle();
  });
}

async function refresh() {
  if (refreshing.value) return;
  const key = `liked.tracks.${auth.profile?.uid ?? 'current'}`;
  refreshing.value = true;
  loadError.value = false;
  remoteTracks.value = readCache<Track[]>(key) ?? remoteTracks.value;
  loading.value = !tracks.value.length;

  await swr<Track[]>(key, () => api.likedTracks(), {
    onData: (data) => {
      remoteTracks.value = data;
    },
    onError: () => { loadError.value = true; },
  });
  loading.value = false;
  refreshing.value = false;
}

onMounted(() => {
  void local.init();
  void refresh();
});
</script>

<style scoped>
.favorites-guide { display: flex; align-items: center; gap: 10px; margin: 24px 0; color: var(--fg-dim); font-size: .92rem; }
.favorites-guide .ic { flex: none; }
.favorites-actions a { text-decoration: none; }
.playlist-tracks-scroll:has(.library-hint) { overflow-y: auto; }
.liked-page {
  height: calc(100vh - 41px - var(--player-height, 78px));
  padding: 0 var(--page-padding, 40px);
}
.favorites-header {
  display: flex;
  align-items: center;
  gap: clamp(22px, 3vw, 36px);
  padding-block: clamp(20px, 4vh, 40px) 18px;
  flex: none;
}
.favorites-intro { min-width: 0; }
.favorites-intro h1 {
  margin: 0;
  font: 740 clamp(30px, 3.6vw, 55px)/1.08 var(--font-creative);
  letter-spacing: -.047em;
}
.favorites-intro p { margin: 6px 0 17px; color: var(--fg-dim); font-size: .83rem; }
.favorites-actions { display: flex; align-items: center; gap: 8px; }
.favorites-actions button:disabled { opacity: .45; }
.favorites-art {
  --disc: clamp(110px, min(16vw, 20vh), 186px);
  position: relative;
  width: calc(var(--disc) * (1 + .26 * (var(--sleeves) - 1)));
  height: var(--disc);
  flex: none;
  isolation: isolate;
}
.favorites-art > div {
  position: absolute;
  inset: 0 auto auto 0;
  width: var(--disc);
  height: 100%;
  border-radius: var(--radius);
  box-shadow: 5px 2px 16px -4px rgba(0,0,0,.42);
}
.favorites-art > div:nth-child(2) { left: calc(.26 * var(--disc)); scale: .9; z-index: -1; }
.favorites-art > div:nth-child(3) { left: calc(.52 * var(--disc)); scale: .8; z-index: -2; }
.favorites-placeholder { display: grid; place-items: center; color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, var(--surface)); }
.liked-head-row { min-height: 42px; color: var(--fg-dim); font-size: .8rem; letter-spacing: normal; text-transform: none; font-weight: 500; }
.favorites-find { display: flex; gap: 12px; align-items: center; flex: 1; min-width: 0; }
.favorites-find:focus-within { color: var(--accent); }
.favorites-find input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; padding: 8px 0; }
.favorites-find input::placeholder { color: var(--fg-dim); }
.favorites-album { width: 313px; }
@media (prefers-reduced-motion: no-preference) {
  .favorites-art > div { transition: translate .22s ease-out; }
  .favorites-art:hover > div:nth-child(2) { translate: 4px 0; }
  .favorites-art:hover > div:nth-child(3) { translate: 9px 0; }
}
@media (max-height: 660px), (max-width: 660px) {
  .favorites-art { --disc: 88px; }
  .favorites-header { padding-block: 14px 8px; gap: 16px; }
  .favorites-intro h1 { font-size: 28px; }
  .favorites-intro p { margin: 4px 0 10px; }
}
@media (max-width: 610px) {
  .favorites-actions span, .favorites-art > div:not(:first-child) { display: none; }
  .favorites-art { width: var(--disc); }
  .favorites-actions .btn { padding-inline: 9px; }
  .favorites-intro h1 { font-size: clamp(21px, 5vw, 28px); }
}
@media (max-width: 370px) { .favorites-art { --disc: 56px; } }
@media (max-height: 430px) { .favorites-art, .favorites-intro h1, .favorites-intro p { display: none; } }
</style>
