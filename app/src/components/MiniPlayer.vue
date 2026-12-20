<template>
  <div
    class="mini-player"
    :class="{
      'mini-artwork': artwork,
      'mini-layout-preview': preview,
      'mini-quiet': quiet,
      'mini-many': miniButtons.length > 5,
      'mini-still': !creative.motionAllowed,
      'mini-with-lyrics': ui.settings.miniLyricsVisible,
      'mini-phrase-motion': ui.motionEnabled && ui.settings.lyricsMotion,
    }"
    :style="rootStyle"
    :inert="preview"
    @mousedown="onRootMouseDown"
    @contextmenu="onContext"
  >
    <div class="mini-top" @dblclick="onDoubleClick">
      <div class="cover mini-cover" @wheel.prevent.stop="adjustVolume">
        <PlayerArtwork :src="player.current?.cover_url" :limit="artwork ? 200 : 100" />
      </div>

      <div class="mini-meta">
        <div class="mini-title" :title="displayTitle">
          <Transition name="pb-swap" mode="out-in">
            <span :key="displayTitle" class="ellipsis">{{ displayTitle }}</span>
          </Transition>
          <AiTag :show="isAiCurrent" />
        </div>
        <div v-if="lyric" :key="lyric" class="mini-lyric ellipsis" :title="lyric">{{ lyric }}</div>
        <div v-else class="mini-artist ellipsis" data-no-drag :title="artistLabel">
          <Transition name="pb-swap" mode="out-in">
            <ArtistsLine
              v-if="player.current"
              :key="player.current.id"
              :artists="player.current.artists"
              :limit="2"
              @navigate="leaveMini"
            />
            <span v-else>Aureon</span>
          </Transition>
        </div>
        <div class="mini-seek">
          <span v-if="ui.settings.miniShowTime" class="mini-time">
            {{ formatDuration(position * 1000) }}
          </span>

          <div class="mini-bar" data-no-drag>
            <canvas v-if="showVisualizer" ref="vizCanvas" class="mini-visualizer" aria-hidden="true" />
            <span v-if="hoverTime" class="mini-seek-hint" aria-hidden="true" :style="{ left: hoverTime.left }">
              {{ scrubbing === null ? hoverTime.label : formatDuration(scrubbing * 1000) }}
            </span>
            <div class="mini-bar-fill" :style="{ width: `${percent}%` }" aria-hidden="true">
              <span class="mini-bar-knob" />
            </div>
            <input
              class="mini-seek-input"
              type="range"
              min="0"
              :max="Math.max(player.duration, 1)"
              step=".1"
              :value="position"
              :disabled="!player.duration"
              aria-label="Позиция трека"
              :aria-valuetext="formatDuration(position * 1000)"
              @pointermove="previewTime"
              @pointerleave="hoverTime = null"
              @pointerup="hoverTime = null"
              @pointercancel="cancelScrub"
              @blur="cancelScrub"
              @input="scrubbing = ($event.target as HTMLInputElement).valueAsNumber"
              @change="commitScrub"
            />
          </div>

          <span v-if="ui.settings.miniShowTime" class="mini-time">
            <DurationToggle :duration="player.duration" :position="position" />
          </span>
        </div>
        <TrackMenu
          v-if="player.current"
          :context-menu="true"
          :track="player.current"
        />
      </div>

      <div class="mini-actions" @dblclick.stop>
        <button
          type="button"
          class="mini-btn mini-switch" data-no-drag
          :aria-label="layoutLabel"
          :title="layoutLabel"
          @click.stop="ui.set('miniLayout', artwork ? 'classic' : 'cover')"
        >
          <Icon :name="artwork ? 'miniClassic' : 'miniCover'" :size="16" />
        </button>
        <MiniPinButton class="mini-btn mini-pin" :preview-pinned="preview ? ui.settings.miniPinned : undefined" />
        <button
          type="button"
          class="mini-btn mini-restore"
          data-no-drag
          aria-label="Вернуться в обычный вид"
          @click.stop="leaveMini()"
        >
          <Icon name="restore" :size="15" />
          <q-tooltip>Обычное окно (Esc)</q-tooltip>
        </button>
      </div>
    </div>

    <div class="mini-toolbar">
      <div class="mini-controls">
        <div
          v-for="id in miniButtons"
          :key="id"
          class="mini-control-slot"
          :class="{ 'mini-control-extra': !isTransport(id) }"
        >
          <button
            v-if="id === 'play'"
            type="button"
            class="mini-btn mini-play"
            data-no-drag
            :aria-label="player.playRequested ? 'Пауза' : 'Играть'"
            :aria-busy="player.loading && player.playRequested"
            :disabled="!player.current"
            @click.stop="player.toggle()"
          >
            <Transition name="ic-pop" mode="out-in">
              <q-spinner
                v-if="player.loading && player.playRequested"
                key="load"
                size="15px"
              />
              <Icon
                v-else
                :key="player.isPlaying ? 'pause' : 'play'"
                :name="player.isPlaying ? 'pause' : 'play'"
                :size="16"
              />
            </Transition>
          </button>

          <button
            v-else-if="id === 'prev'"
            type="button"
            class="mini-btn"
            :disabled="!player.hasPrev && player.progress <= 3"
            data-no-drag
            aria-label="Предыдущий трек"
            @click.stop="player.prev()"
          >
            <Icon name="prev" :size="16" />
            <q-tooltip>Предыдущий трек</q-tooltip>
          </button>

          <button
            v-else-if="id === 'next'"
            type="button"
            class="mini-btn"
            data-no-drag
            aria-label="Следующий трек"
            :disabled="!player.current"
            @click.stop="player.next(false)"
          >
            <Icon name="next" :size="16" />
            <q-tooltip>{{ nextHint }}</q-tooltip>
          </button>

          <button
            v-else-if="id === 'shuffle'"
            type="button"
            class="mini-btn"
            :aria-pressed="player.shuffle"
            data-no-drag
            aria-label="Перемешать"
            @click.stop="player.toggleShuffle()"
          >
            <Icon name="shuffle" :size="15" />
            <q-tooltip>Перемешать</q-tooltip>
          </button>

          <button
            v-else-if="id === 'repeat'"
            type="button"
            class="mini-btn"
            :class="{ on: player.repeat !== 'off' }"
            data-no-drag
            aria-label="Повтор"
            @click.stop="player.cycleRepeat()"
          >
            <Icon
              :name="player.repeat === 'one' ? 'repeatOne' : 'repeat'"
              :size="15"
            />
            <q-tooltip>Повтор</q-tooltip>
          </button>

          <button
            v-else-if="id === 'like'"
            type="button"
            class="mini-btn"
            :class="{ on: isLiked }"
            :aria-pressed="isLiked"
            :disabled="!player.current"
            data-no-drag
            aria-label="Нравится"
            @click.stop="player.current && player.like()"
          >
            <Icon :name="isLiked ? 'heartFilled' : 'heart'" :size="15" />
            <q-tooltip>Нравится</q-tooltip>
          </button>

          <button
            v-else-if="id === 'dislike'"
            type="button"
            class="mini-btn"
            :disabled="!player.current"
            data-no-drag
            aria-label="Не нравится"
            @click.stop="player.current && player.dislike()"
          >
            <Icon name="heartOff" :size="15" />
            <q-tooltip>Не нравится</q-tooltip>
          </button>

          <button
            v-else-if="id === 'lyrics'"
            type="button"
            class="mini-btn"
            :class="{ on: ui.settings.miniLyricsVisible }"
            :aria-pressed="ui.settings.miniLyricsVisible"
            data-no-drag
            aria-label="Строка текста в мини-плеере"
            @click.stop="ui.set('miniLyricsVisible', !ui.settings.miniLyricsVisible)"
          >
            <Icon name="lyrics" :size="15" />
            <q-tooltip>Текст песни</q-tooltip>
          </button>

        </div>
      </div>
      <VolumeControl :show-slider="ui.settings.miniVolumeSlider" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import AiTag from "@/components/AiTag.vue";
import PlayerArtwork from "@/components/player/PlayerArtwork.vue";
import ArtistsLine from "@/components/ArtistsLine.vue";
import TrackMenu from "@/components/TrackMenu.vue";
import DurationToggle from "@/components/player/DurationToggle.vue";
import VolumeControl from "@/components/player/VolumeControl.vue";
import MiniPinButton from "@/components/player/MiniPinButton.vue";
import { useVisualizer } from "@/composables/useVisualizer";
import { formatDuration } from "@/lib/format";
import { useVolumeWheel } from "@/composables/useVolumeWheel";
import { usePlayerPalette } from "@/composables/usePlayerPalette";
import { ensureAiArtists, isAiArtist } from "@/lib/aiTag";
import { startWindowDrag } from "@/lib/window";
import { useCreativeStore } from "@/stores/creative";
import { useLibraryStore } from "@/stores/library";
import { usePanelsStore } from "@/stores/panels";
import { usePlayerStore } from "@/stores/player/index";
import { useUiStore } from "@/stores/ui/index";

const props = withDefaults(defineProps<{ preview?: boolean; lyric?: string }>(), {
  preview: false,
});

const player = usePlayerStore();
const panels = usePanelsStore();
const library = useLibraryStore();
const ui = useUiStore();
const router = useRouter();
const creative = useCreativeStore();
const adjustVolume = useVolumeWheel();

const artwork = computed(() => ui.settings.miniLayout === "cover");
const layoutLabel = computed(() => artwork.value ? "Включить вид «Классика»" : "Включить вид «Обложка»");
const isTransport = (id: string) => id === "prev" || id === "play" || id === "next";
const miniButtons = computed(() => ui.activeMiniButtons());
const palette = usePlayerPalette(() => player.current?.cover_url);

function onRootMouseDown(event: MouseEvent) {
  if (props.preview) return;
  startWindowDrag(event);
}

function onDoubleClick(event: MouseEvent) {
  if ((event.target as Element).closest("[data-no-drag],button")) return;
  void leaveMini();
}

async function leaveMini() {
  if (props.preview) return;
  await panels.exitMini();
}

async function onContext(event: MouseEvent) {
  if (props.preview) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest(".mini-meta, .mini-toolbar")) return;
  event.preventDefault();
  await panels.exitMini();
  await router.push({ path: "/settings", query: { section: "mini" } });
}

const artistLabel = computed(() => player.current?.artists.map(artist => artist.name).join(", "));
const nextHint = computed(() => {
  const song = player.queue[player.index + 1];
  return song ? `Дальше · ${song.title}` : "Следующий трек";
});
const primaryArtistId = computed(
  () => player.current?.artists?.[0]?.id ?? null,
);
const isAiCurrent = computed(() => isAiArtist(primaryArtistId.value));
const displayTitle = computed(
  () => player.current?.title || "Ничего не играет",
);

watch(
  () => player.current?.id,
  (id) => {
    if (!id) return;
    if (primaryArtistId.value) ensureAiArtists([primaryArtistId.value]);
  },
  { immediate: true },
);

const scrubbing = ref<number | null>(null);
const position = computed(() => scrubbing.value ?? player.progress);
const percent = computed(() =>
  player.duration > 0
    ? Math.max(0, Math.min(100, (position.value / player.duration) * 100))
    : 0,
);

const isLiked = computed(() =>
  player.current ? library.liked(player.current.id) : false,
);

const hoverTime = ref<{ left: string; label: string } | null>(null);
function previewTime(event: PointerEvent) {
  const input = event.currentTarget as HTMLInputElement;
  if (input.disabled || !input.clientWidth || event.pointerType === "touch") return;
  const ratio = Math.max(0, Math.min(1, event.offsetX / input.clientWidth));
  hoverTime.value = {
    left: `${ratio * 100}%`,
    label: formatDuration(player.duration * ratio * 1000),
  };
}
function cancelScrub() {
  hoverTime.value = null;
  scrubbing.value = null;
}

function commitScrub() {
  const target = scrubbing.value;
  cancelScrub();
  if (target !== null) player.seek(target);
}
watch([() => player.current?.id, artwork], cancelScrub);

const quiet = computed(() => !props.preview && ui.settings.miniHoverControls && player.isPlaying);
const vizCanvas = ref<HTMLCanvasElement | null>(null);
const showVisualizer = computed(() => ui.settings.miniVisualizer && creative.motionAllowed);
useVisualizer(vizCanvas, () => showVisualizer.value, { mode: "trace", bars: 36 });

const rootStyle = computed(() => ({
  "--mini-h": props.preview ? `${ui.settings.miniHeight}px` : "100vh",
  "--mini-w": props.preview ? `${ui.settings.miniWidth}px` : "100vw",
  "--mini-count": miniButtons.value.length,
  "--mini-art-accent": palette.value?.accent,
  "--mini-ink": palette.value?.dark,
}));

function onKey(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  event.preventDefault();
  void panels.exitMini();
}

onMounted(() => {
  if (props.preview) return;
  window.addEventListener("keydown", onKey);
  document.documentElement.dataset.mini = "1";
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  if (!props.preview) delete document.documentElement.dataset.mini;
});
</script>

<style scoped>
.mini-player.mini-layout-preview {
  position: absolute;
  z-index: 1;
  border-radius: 14px;
  pointer-events: none;
}
</style>
