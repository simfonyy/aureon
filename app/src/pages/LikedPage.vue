<template>
  <q-page class="liked-page">
    <header class="liked-page-header favorites-header">
      <div class="favorites-intro">
        <h1>Мне нравится</h1>
        <p>{{ plural(tracks.length, "трек", "трека", "треков") }}</p>
        <div class="favorites-actions">
          <button type="button" class="btn" :disabled="refreshing" @click="refresh">
            <Icon name="repeat" :size="15" /> Обновить
          </button>
          <button type="button" class="btn-solid" :disabled="!tracks.length" @click="playFrom(0)">
            <Icon name="play" :size="15" /> Слушать
          </button>
          <button type="button" class="btn" :disabled="!tracks.length" @click="shufflePlay">
            <Icon name="shuffle" :size="15" /> Перемешать
          </button>
        </div>
      </div>
      <div class="favorites-art" aria-hidden="true">
        <div v-if="!covers.length" class="favorites-placeholder"><Icon name="heartFilled" :size="44" /></div>
        <img v-for="url in covers" :key="url" :src="url" alt="" decoding="async" />
      </div>
    </header>
    <div v-if="loading" class="playlist-loading">
      <q-spinner size="24px" color="primary" />
    </div>

    <div v-else class="playlist-tracks-scroll">
      <div v-if="loadError" class="q-pa-sm" role="status">
        Не удалось обновить список. <button type="button" class="btn" @click="refresh">Повторить</button>
      </div>
      <div class="head-row liked-head-row">
        <div style="width: 20px; text-align: center">#</div>
        <div style="width: 38px" />
        <div class="col">Название</div>
        <div class="gt-sm" style="width: 190px">Альбом</div>
        <div style="width: 40px; text-align: right">Время</div>
      </div>

      <q-virtual-scroll
        v-if="tracks.length"
        v-slot="{ item, index }"
        class="track-virtual"
        :items="tracks"
        :virtual-scroll-item-size="52"
        :virtual-scroll-slice-size="20"
      >
        <TrackRow
          :key="`${item.id}-${index}`"
          :track="item"
          :index="index"
          @play="playFrom(index)"
        />
      </q-virtual-scroll>

      <div v-else-if="!loadError" class="dim t-13 q-py-xl">Здесь пока ничего нет</div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import Icon from "@/components/Icon.vue";
import { computed, onMounted, ref } from "vue";
import TrackRow from "@/components/TrackRow.vue";
import { api } from "@/api/client";
import type { Track } from "@/api/types";
import { plural } from "@/lib/format";
import { readCache, swr } from "@/lib/cache";
import { usePlayerStore } from "@/stores/player/index";
import {useLibraryStore} from '@/stores/library';
import {useLibraryToolsStore} from '@/stores/libraryTools';
import {asTrack} from '@/lib/libraryTools/model';
import {convertFileSrc} from '@tauri-apps/api/core';

import { useAuthStore } from "@/stores/auth";

const player = usePlayerStore();
const auth = useAuthStore();
const remoteTracks = ref<Track[]>([]),library=useLibraryStore(),local=useLibraryToolsStore();
const tracks=computed<Track[]>(()=>[...local.entries.filter(row=>library.likedIds.includes(row.id)).map(row=>asTrack(row,convertFileSrc)),...remoteTracks.value]);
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
  if (tracks.value.length) void player.playQueue(tracks.value, i);
}

function shufflePlay() {
  if (!tracks.value.length) return;
  const start = Math.floor(Math.random() * tracks.value.length);
  void player.playQueue(tracks.value, start).then(() => {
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
.favorites-header { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: clamp(16px, 3vw, 40px) 0; border-bottom: 1px solid var(--line); }
.favorites-intro h1 { margin: 0; font-size: clamp(32px, 4.5vw, 64px); line-height: 1.05; letter-spacing: -.05em; font-weight: 730; }
.favorites-intro p { margin: 8px 0 20px; color: var(--fg-dim); }
.favorites-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.favorites-actions button:disabled { opacity: .45; }
.favorites-art { display: flex; align-items: center; padding: 12px 14px; isolation: isolate; }
.favorites-art img, .favorites-placeholder { width: clamp(62px, 8vw, 116px); aspect-ratio: 1; border-radius: 8px; object-fit: cover; box-shadow: 0 3px 14px #0005; }
.favorites-art img + img { margin-left: -32px; }
.favorites-art img:first-child { transform: rotate(-8deg); }
.favorites-art img:nth-child(3) { transform: rotate(8deg); }
.favorites-placeholder { display: grid; place-items: center; color: var(--accent); background: var(--surface-2); }
@media (max-width: 560px) {
  .favorites-art img:not(:last-child) { display: none; }
  .favorites-art img + img { margin-left: 0; }
  .favorites-header { gap: 6px; }
}
</style>