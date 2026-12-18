<template>
  <div
    class="row-track"
    :class="{
      on: isCurrent,
      drop: dropTarget,
      dragging,
      picked: selected,
      disliked: isDisliked,
    }"
    :data-track-index="index"
    @dblclick="emit('play')"
    @click="onRowClick"
  >
    <div
      v-if="reorderable"
      class="handle"
      @pointerdown.stop.prevent="emit('reorderStart', index, $event)"
    >
      <Icon name="drag" :size="16" />
    </div>

    <button
      v-if="selectable"
      class="track-check-box"
      :class="{ on: selected }"
      type="button"
      :title="selected ? 'Снять выделение' : 'Выделить трек'"
      @click.stop="emit('toggleSelect', $event)"
    >
      <Icon v-if="selected" name="check" :size="13" />
    </button>

    <button type="button" class="row-start"
      :aria-label="(isCurrent && player.isPlaying ? 'Пауза, ' : 'Включить ') + displayTitle"
      @dblclick.stop @click.stop="onPlayClick">
      <span v-if="isCurrent && player.isPlaying" class="playing-bars" aria-hidden="true"><i /><i /><i /></span>
      <span v-else-if="showIndex" class="num">{{ index + 1 }}</span>
      <Icon :name="isCurrent && player.isPlaying ? 'pause' : 'play'" class="num-play" :size="16" />
    </button>

    <div v-if="showCover" class="cover" style="width: 38px; height: 38px">
      <CoverThumb
        loading="lazy"
        v-if="track.cover_url"
        :src="track.cover_url"
      />
      <Icon v-else name="note" :size="15" class="faint" />
    </div>

    <div class="col" style="min-width: 0">
      <div class="row-track-title">
        <span class="ellipsis t-13 w-500" :title="displayTitle">{{ displayTitle }}</span>
        <AiTag :show="isAi" />
        <MusicClipButton :track="track" />

        <Icon
          v-if="downloaded"
          name="download"
          :size="13"
          class="faint row-track-saved"
        />

        <div v-if="isDisliked" class="row-track-disliked">
          <Icon name="heartOff" :size="13" />
          <q-tooltip>Отмечен как «Не нравится»</q-tooltip>
        </div>

      </div>
      <div class="dim t-12 ellipsis">
        <ArtistsLine :artists="track.artists" />
      </div>
    </div>

    <div v-if="showAlbum" class="track-album dim t-12 ellipsis gt-sm">
      <span
        v-if="track.album_id"
        class="link"
        @click.stop="openAlbum(track.album_id)"
      >
        {{ track.album_title }}
      </span>
      <span v-else>{{ track.album_title }}</span>
    </div>

    <div class="actions" @dblclick.stop>
      <button v-if="reorderable" type="button" class="icon-btn icon-sm remove" aria-label="Удалить из плейлиста" @click.stop="emit('remove')">
        <Icon name="trash" :size="16" />
        <q-tooltip>Удалить из плейлиста</q-tooltip>
      </button>
      <button type="button" class="icon-btn icon-sm rate" :class="{ on: isLiked }" :aria-pressed="isLiked"
        :aria-label="isLiked ? 'Убрать из «Мне нравится»' : 'Нравится'" @click.stop="library.toggleLike(track)">
        <Icon :name="isLiked ? 'heartFilled' : 'heart'" :size="16" />
      </button>
      <button type="button" class="icon-btn icon-sm" :aria-label="'Действия с треком ' + displayTitle" @click.stop>
        <Icon name="moreH" :size="16" />
        <TrackMenu :track="track" :playlist-kind="playlistKind" @remove="emit('remove')" />
      </button>
    </div>

    <div class="faint t-12 duration">
      {{ formatDuration(track.duration_ms) }}
    </div>

    <TrackMenu
      :context-menu="true"
      :track="track"
      :playlist-kind="playlistKind"
      @remove="emit('remove')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { useRouter } from "vue-router";
import ArtistsLine from "@/components/ArtistsLine.vue";
import AiTag from "@/components/AiTag.vue";
import MusicClipButton from '@/components/clips/MusicClipButton.vue';
import CoverThumb from '@/components/CoverThumb.vue';
import Icon from "@/components/Icon.vue";
import TrackMenu from "@/components/TrackMenu.vue";
import type { Track } from "@/api/types";
import { formatDuration } from "@/lib/format";
import { ensureAiArtists, isAiArtist } from "@/lib/aiTag";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";

const props = withDefaults(
  defineProps<{
    track: Track;
    index: number;
    showCover?: boolean;
    showAlbum?: boolean;
    showIndex?: boolean;
    playlistKind?: number | string | null;
    dragging?: boolean;
    dropTarget?: boolean;
    selectable?: boolean;
    selected?: boolean;
    downloaded?: boolean;
  }>(),
  {
    showCover: true,
    showAlbum: true,
    showIndex: true,
    playlistKind: null,
    dragging: false,
    dropTarget: false,
    selectable: false,
    selected: false,
    downloaded: false,
  },
);

const emit = defineEmits<{
  play: [];
  remove: [];
  reorderStart: [number, PointerEvent];
  toggleSelect: [MouseEvent];
}>();

function onRowClick(event: MouseEvent) {
  if (!props.selectable) return;
  if (props.selected || event.ctrlKey || event.metaKey || event.shiftKey)
    emit("toggleSelect", event);
}

function onPlayClick() {
  if (isCurrent.value) {
    player.toggle();
    return;
  }
  emit("play");
}

const router = useRouter();
const player = usePlayerStore();
const library = useLibraryStore();

const primaryArtistId = computed(() => props.track.artists?.[0]?.id ?? null);
const isAi = computed(() => isAiArtist(primaryArtistId.value));
const displayTitle = computed(() => props.track.title);
watch(
  primaryArtistId,
  (id) => {
    if (id) ensureAiArtists([id]);
  },
  { immediate: true },
);

const isCurrent = computed(() => player.current?.id === props.track.id);
const isLiked = computed(() => library.liked(props.track.id));
const isDisliked = computed(() => library.disliked(props.track.id));
const reorderable = computed(
  () => props.playlistKind !== null && props.playlistKind !== undefined,
);

function openAlbum(id: string) {
  if (id) void router.push(`/album/${id}`);
}
</script>
