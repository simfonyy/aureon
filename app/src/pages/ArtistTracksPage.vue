<template>
  <q-page class="scroll-page catalog-page artist-tracks-page">
    <q-virtual-scroll
      :key="id"
      class="catalog-scroll track-virtual"
      :items="tracks"
      :virtual-scroll-item-size="rowSize"
      :virtual-scroll-slice-size="24"
    >
      <template #before>
        <header class="artist-tracks-heading">
          <button class="more-link" type="button" @click="back">
            <Icon name="chevronLeft" :size="14" />
            <span class="ellipsis">{{ name || "Артист" }}</span>
          </button>
          <div class="artist-tracks-title">
            <h1 class="h1">Все треки</h1>
            <span v-if="tracks.length" class="dim">{{ tracks.length.toLocaleString("ru-RU") }}</span>
          </div>
          <div class="head-actions">
            <button class="btn-solid" type="button" :disabled="!tracks.length" @click="playFrom(0)">
              <Icon name="play" :size="15" />
              <span>Слушать</span>
            </button>
            <button class="btn" type="button" :disabled="!tracks.length" title="Перемешать" @click="shufflePlay">
              <Icon name="shuffle" :size="16" />
              <span>Перемешать</span>
            </button>
            <button class="icon-btn" type="button" :disabled="!tracks.length" title="Добавить в очередь" @click="enqueueAll">
              <Icon name="addQueue" :size="19" />
            </button>
          </div>
        </header>
        <div v-if="loading" class="flex flex-center" style="height: 220px">
          <q-spinner size="26px" color="primary" />
        </div>
        <div v-else-if="error" class="dim t-13">{{ error }}</div>
      </template>
      <template #default="{ item, index }">
        <TrackRow
          :key="item.id + '-' + index"
          :track="item"
          :index="index"
          :show-album="true"
          @play="playFrom(index)"
        />
      </template>
    </q-virtual-scroll>
  </q-page>
</template>

<script setup lang="ts">
import { trackRowHeight } from '@/lib/trackMetrics';
import { phoneLayout } from '@/lib/phoneLayout';
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { Notify } from "quasar";
import { api } from "@/api/client";
import type { ArtistPage, Track } from "@/api/types";
import Icon from "@/components/Icon.vue";
import { useUiStore } from "@/stores/ui/index";
import TrackRow from "@/components/TrackRow.vue";
import { readCache, swr } from "@/lib/cache";
import { usePlayerStore } from "@/stores/player/index";

const props = defineProps<{ id: string }>();
const router = useRouter();
const player = usePlayerStore();
const tracks = ref<Track[]>([]);
const ui = useUiStore();
const rowSize = computed(() => trackRowHeight(ui.settings.density, phoneLayout));
const name = ref("");
const loading = ref(false);
const error = ref("");

function back() {
  void router.push(`/artist/${props.id}`);
}

function playFrom(index: number) {
  if (tracks.value.length) void player.playQueue(tracks.value, index);
}

function shufflePlay() {
  if (!tracks.value.length) return;
  void player.playQueue(tracks.value, 0).then(() => {
    if (!player.shuffle) player.toggleShuffle();
  });
}

function enqueueAll() {
  if (!tracks.value.length) return;
  tracks.value.forEach((track) => player.enqueue(track));
  Notify.create({ message: `В очередь добавлено: ${tracks.value.length}` });
}

async function load() {
  const id = props.id;
  error.value = "";
  name.value = readCache<ArtistPage>(`artist.${props.id}`)?.name ?? "";
  const key = `artist.tracks.${props.id}`;
  const cached = readCache<Track[]>(key) ?? [];
  tracks.value = cached;
  loading.value = !cached.length;

  await swr<Track[]>(key, () => api.artistTracks(id), {
    onData: (list) => {
      if (props.id !== id) return;
      tracks.value = list;
      if (!list.length) error.value = "У артиста не нашлось доступных треков";
    },
    onSettled: () => {
      if (props.id === id) loading.value = false;
    },
  });
}

watch(() => props.id, load);
onMounted(load);
</script>
