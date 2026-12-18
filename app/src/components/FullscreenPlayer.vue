<template>
  <Teleport to="body">
    <Transition name="fs" :duration="ui.motionEnabled ? { enter: 280, leave: 320 } : 0">
      <div
        v-if="player.fullscreen && player.current"
        class="fs-player"
        :style="paletteStyle"
        @pointermove="pointerMoved"
        :class="{ 'with-queue': showQueue, 'has-clip-background': clipReady, 'clip-idle': clipReady && docked && !showQueue && !trackMenuOpen, 'clip-peek': clipReady && peek && !showQueue }"
      >
        <div v-if="!clipReady && !ui.settings.economyMode" class="fs-ambient" aria-hidden="true">
          <Transition name="fs-light">
            <div v-if="coverUrl" :key="coverUrl" class="fs-backdrop" :style="{ backgroundImage: `url(${JSON.stringify(coverUrl)})` }" />
          </Transition>
          <div class="fs-shade" />
        </div>
        <MusicClipBackdrop v-if="ui.videoBackgroundEnabled" class="fs-clip-backdrop" :track="player.current" :enabled="ui.videoBackgroundEnabled" :blur-px="ui.settings.musicVideoBlur" :active="player.fullscreen && !player.showLyrics && !player.loading" :position="player.progress" :playing="player.isPlaying" :playback-rate="player.playbackRate" :pending-resume="player.pendingResume" :alignment-allowed="!player.censorReplaced && !player.playingLocal" @ready="clipReady = $event" @loading="clipAligning = $event" @error="clipError" />

        <div class="fs-top">
          <ListeningTabs :queue="showQueue" @toggle-queue="showQueue = !showQueue" />
          <div class="fs-drag" @mousedown="onDrag" @dblclick="toggleNative" />
          <div class="fs-top-actions">
            <ClipBackgroundControl :show-hint="false" :track="player.current" :active="player.fullscreen && !player.showLyrics" />
            <span v-if="clipAligning" class="clip-alignment-status" role="status"><q-spinner size="12px" />Загрузка клипа…</span>
            <button type="button" class="icon-btn round" :aria-label="native ? 'Оконный режим' : 'Весь экран'" @click="toggleNative">
              <Icon :name="native ? 'restore' : 'expand'" :size="16" />
              <q-tooltip>
                {{ native ? "Оконный режим" : "Весь экран" }}
              </q-tooltip>
            </button>
            <button type="button" class="icon-btn round" aria-label="Закрыть полноэкранный плеер" @click="close">
              <Icon name="close" :size="19" />
              <q-tooltip>Закрыть (Esc)</q-tooltip>
            </button>
          </div>
        </div>

        <div class="fs-body">
          <div class="fs-stage">
            <div class="fs-dock" @focusin="revealDock">
              <div class="fs-art">
                <Transition name="fs-swap">
                  <img
                    v-if="coverUrl"
                    :key="coverUrl"
                    :src="coverUrl"
                    decoding="async"
                    alt=""
                    @error="coverFailed = true"
                    @click="openLyrics"
                  />
                  <Icon v-else name="note" :size="72" class="faint" />
                </Transition>
                <div class="fs-player-actions" :class="{ 'menu-open': trackMenuOpen }" data-no-drag @click.stop>
                  <button
                    type="button"
                    class="fs-ctl fs-art-menu"
                    aria-label="Меню трека"
                    :aria-expanded="trackMenuOpen"
                  >
                    <Icon name="more" :size="19" />
                    <TrackMenu :track="player.current" @before-show="trackMenuOpen = true" @hide="trackMenuOpen = false" />
                  </button>
                  <div v-if="clipReady" class="fs-art-row">
                    <button
                      type="button"
                      class="fs-ctl"
                      aria-label="Предыдущий трек"
                      :disabled="!player.hasPrev && player.progress <= 3"
                      @click.stop="player.prev()"
                    >
                      <Icon name="prev" :size="22" />
                      <q-tooltip>Предыдущий</q-tooltip>
                    </button>
                    <button
                      type="button"
                      class="fs-ctl fs-ctl-main"
                      :aria-busy="player.loading && player.playRequested"
                      :aria-label="player.playRequested ? 'Пауза' : 'Воспроизвести'"
                      @click.stop="player.toggle()"
                    >
                      <Icon
                        :name="player.playRequested ? 'pause' : 'play'"
                        :size="28"
                      />
                      <q-tooltip>
                        {{ player.playRequested ? "Пауза" : "Играть" }}
                      </q-tooltip>
                    </button>
                    <button
                      type="button"
                      class="fs-ctl"
                      aria-label="Следующий трек"
                      :disabled="!player.hasNext"
                      @click.stop="player.next()"
                    >
                      <Icon name="next" :size="22" />
                      <q-tooltip>Следующий</q-tooltip>
                    </button>
                  </div>
                  <VolumeControl class="fs-art-volume" orientation="vertical" />
                  <button
                    type="button"
                    class="fs-ctl fs-art-like"
                    :aria-label="liked ? 'Убрать лайк' : 'Мне нравится'"
                    :aria-pressed="liked"
                    :class="{ on: liked }"
                    @click.stop="like"
                  >
                    <Icon :name="liked ? 'heartFilled' : 'heart'" :size="19" />
                    <q-tooltip>
                      {{ liked ? "Убрать лайк" : "Мне нравится" }}
                    </q-tooltip>
                  </button>
                </div>
              </div>

              <div class="fs-details">
                <Transition name="fs-swap" mode="out-in">
                  <div :key="player.current.id" class="fs-meta">
                    <router-link v-if="!clipReady && albumLabel && player.current.album_id" class="fs-album" :to="'/album/' + player.current.album_id" @click="close">
                      <Icon name="album" :size="17" /><span class="ellipsis">{{ albumLabel }}</span>
                    </router-link>
                    <div v-else-if="!clipReady && albumLabel" class="fs-album">
                      <Icon name="album" :size="17" /><span class="ellipsis">{{ albumLabel }}</span>
                    </div>
                    <div class="fs-title" :class="{ ellipsis: clipReady }" :title="player.current.title">{{ player.current.title }}</div>
                    <div class="fs-artists ellipsis">
                      <ArtistsLine :artists="player.current.artists" :limit="3" />
                    </div>
                  </div>
                </Transition>

                <div v-seek-preview="player.duration" class="fs-progress">
                  <span class="t-11 faint">{{
                    formatDuration(seekValue * 1000)
                  }}</span>
                  <PlaybackSlider :playing="player.isPlaying && scrubbing === null"
                    dense
                    aria-label="Позиция воспроизведения"
                    color="white"
                    :model-value="seekValue"
                    :min="0"
                    :max="Math.max(player.duration, 1)"
                    :step="1"
                    @update:model-value="onSeekInput"
                    @change="onSeekCommit"
                  />
                  <span class="t-11 faint"><DurationToggle :position="seekValue" :duration="player.duration" /></span>
                </div>
                <ListeningTransport v-if="!clipReady" />
                <button v-if="!clipReady && !showQueue && following" class="fs-following" type="button" aria-label="Открыть очередь треков"
                  :title="[following.title, artistNames(following.artists)].filter(Boolean).join(' — ')" @click="showQueue = true">
                  <span :key="following.id" class="fs-following-track">
                    <img v-if="following.cover_url" :src="following.cover_url" alt="" decoding="async" />
                    <Icon v-else name="queue" :size="21" />
                    <span class="fs-following-copy">
                      <small>Дальше</small>
                      <strong class="ellipsis">{{ following.title }}</strong>
                      <span class="ellipsis">{{ artistNames(following.artists) }}</span>
                    </span>
                    <span v-if="following.duration_ms" class="fs-following-time">{{ formatDuration(following.duration_ms) }}</span>
                  </span>
                  <Icon name="chevronRight" :size="15" />
                </button>
              </div>
            </div>
          </div>

          <Transition name="fs-q">
            <LyricsQueue v-if="showQueue" class="fs-list" @close="showQueue = false" />
          </Transition>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import PlaybackSlider from "@/components/player/PlaybackSlider.vue";
import DurationToggle from "@/components/player/DurationToggle.vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import ArtistsLine from "@/components/ArtistsLine.vue";
import Icon from "@/components/Icon.vue";
import TrackMenu from "@/components/TrackMenu.vue";
import VolumeControl from "@/components/player/VolumeControl.vue";
import ClipBackgroundControl from '@/components/clips/ClipBackgroundControl.vue';
import ListeningTabs from '@/components/player/ListeningTabs.vue';
import ListeningTransport from '@/components/player/ListeningTransport.vue';
import { useCoverPalette } from '@/composables/useCoverPalette';
import LyricsQueue from '@/components/lyrics/LyricsQueue.vue';
import { defineAsyncComponent } from 'vue';
const MusicClipBackdrop = defineAsyncComponent(() => import('@/components/clips/MusicClipBackdrop.vue'));
import { Notify } from 'quasar';
import { formatDuration, artistNames } from "@/lib/format";
import { vSeekPreview } from "@/components/player/seekPreview";
import { largeCoverUrl, thumbnailUrl } from '@/lib/coverArtwork';
import {
  isNativeFullscreen,
  setNativeFullscreen,
  startWindowDrag,
} from "@/lib/window";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";
import { useUiStore } from '@/stores/ui';

const player = usePlayerStore();
const ui = useUiStore();
function clipError(message: string) { Notify.create({ message, group: `clip-background-${player.current?.id}`, timeout: 5000 }); }
const library = useLibraryStore();
const route = useRoute();
const clipAligning = ref(false);
const clipReady = ref(false);
watch(() => [player.current?.id, ui.videoBackgroundEnabled], () => {
  clipReady.value = false;
  clipAligning.value = false;
});
const coverFailed = ref(false);
watch(() => [player.current?.id, player.current?.cover_url], () => { coverFailed.value = false; });

const showQueue = ref(false);
const trackMenuOpen = ref(false);
const docked = ref(false);
const peek = ref(false);
let idleTimer: number | undefined;

function settleDock() {
  window.clearTimeout(idleTimer);
  if (clipReady.value && !showQueue.value && !trackMenuOpen.value) docked.value = true;
}

function revealDock() {
  if (!clipReady.value) return;
  window.clearTimeout(idleTimer);
  if (docked.value) peek.value = true;
  docked.value = false;
  idleTimer = window.setTimeout(() => {
    if (!document.querySelector('.fs-dock :focus-visible, .fs-dock :active')) settleDock();
  }, 2000);
}

function pointerMoved(event: PointerEvent) {
  if (!document.hasFocus() || (!event.movementX && !event.movementY)) return;
  if (!docked.value || (event.target as HTMLElement).closest('.fs-dock')) revealDock();
}

watch(() => [clipReady.value, showQueue.value, trackMenuOpen.value], () => {
  window.clearTimeout(idleTimer);
  docked.value = false;
  peek.value = false;
  if (clipReady.value && !document.hasFocus()) settleDock();
  else if (clipReady.value && !showQueue.value && !trackMenuOpen.value) revealDock();
});
const native = ref(false);
let nativeCloseTimer: number | undefined;
let nativeReadVersion = 0;

function cancelNativeClose() {
  if (nativeCloseTimer !== undefined) window.clearTimeout(nativeCloseTimer);
  nativeCloseTimer = undefined;
}

const coverUrl = computed(() => {
  const original = player.current?.cover_url || '';
  if (coverFailed.value) return original;
  return ui.settings.economyMode ? thumbnailUrl(original, 400) : largeCoverUrl(original);
});

const scrubbing = ref<number | null>(null);
const seekValue = computed(() => scrubbing.value ?? player.progress);

function onSeekInput(value: number | null) {
  scrubbing.value = Number(value ?? 0);
}

function onSeekCommit(value: number | null) {
  const target = Number(value ?? 0);
  scrubbing.value = null;
  player.seek(target);
}
const liked = computed(() =>
  player.current ? library.liked(player.current.id) : false,
);

const { style: paletteStyle } = useCoverPalette(() => player.fullscreen ? player.current?.cover_url : null);
const following = computed(() => player.queue[player.index + 1]);
const albumLabel = computed(() => {
  const album = player.current?.album_title?.trim();
  return album && album.toLowerCase() !== player.current?.title.trim().toLowerCase() ? album : '';
});

function onDrag(event: MouseEvent) {
  if (event.button !== 0 || native.value) return;
  void startWindowDrag(event);
}

function like() {
  if (player.current) void library.toggleLike(player.current);
}

function openLyrics() {
  void player.openLyricsFullscreen();
}

async function toggleNative() {
  const value = !native.value;
  const ok = await setNativeFullscreen(value);
  native.value = ok ? value : await isNativeFullscreen();
}

function close() {
  const wasNative = native.value;
  cancelNativeClose();
  showQueue.value = false;
  player.closeFullscreen();
  if (!wasNative) return;
  native.value = false;
  nativeCloseTimer = window.setTimeout(() => {
    nativeCloseTimer = undefined;
    if (!player.fullscreen) void setNativeFullscreen(false);
  }, 340);
}

function onKey(event: KeyboardEvent) {
  if (!player.fullscreen || event.defaultPrevented || event.repeat) return;
  if (event.key === 'F11' && !event.altKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    void toggleNative();
    return;
  }
  if (event.key === "Escape" && !trackMenuOpen.value && !document.querySelector('.q-menu, .q-dialog')) {
    event.preventDefault();
    if (showQueue.value) showQueue.value = false;
    else close();
  }
}

watch(
  () => player.fullscreen,
  (open) => {
    const request = ++nativeReadVersion;
    if (open) {
      cancelNativeClose();
      void isNativeFullscreen().then((value) => {
        if (request === nativeReadVersion && player.fullscreen) native.value = value;
      });
      return;
    }
    showQueue.value = false;
    trackMenuOpen.value = false;
    if (!player.showLyrics && native.value) {
      native.value = false;
      void setNativeFullscreen(false);
    }
  },
);

watch(() => player.showLyrics, visible => {
  if (!visible && !player.fullscreen && native.value) {
    native.value = false;
    void setNativeFullscreen(false);
  }
});

watch(
  () => route.fullPath,
  () => {
    if (player.fullscreen) close();
  },
);

onMounted(() => {
  window.addEventListener("keydown", onKey);
  window.addEventListener("blur", settleDock);
});

onBeforeUnmount(() => {
  window.clearTimeout(idleTimer);
  window.removeEventListener("blur", settleDock);
  nativeReadVersion++;
  const shouldExit = native.value || nativeCloseTimer !== undefined;
  cancelNativeClose();
  if (shouldExit) void setNativeFullscreen(false);
  window.removeEventListener("keydown", onKey);
});
</script>

<style scoped>
.fs-player { overflow:clip;--clip-control-fg:#ffffffb3;--clip-control-hover:#fff;--clip-control-hover-bg:#ffffff18;--clip-control-on:#fff; }
.fs-clip-backdrop { z-index:1; }
.clip-alignment-status { display:inline-flex;align-items:center;gap:7px;color:#ffffffb3;font-size:12px;margin-inline:4px 10px; }
.fs-stage { container-type: inline-size; }

.fs-dock {
  --dock-shift: 0px;
  --dock-motion: 250ms cubic-bezier(.22, .65, .28, 1);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(10px, 2vh, 20px);
  width: min(560px, 100%);
  min-width: 0;
  translate: var(--dock-shift) 0;
  transition: width var(--dock-motion), translate var(--dock-motion), opacity .22s ease, transform .26s ease;
}

.fs-dock .fs-art {
  --cover-limit: 460px;
  --art-size: min(50vh, var(--cover-limit), 100%, max(150px, calc(100dvh - 225px)));
  width: var(--art-size);
  height: auto;
  flex-shrink: 0;
  aspect-ratio: 1;
  container-type: inline-size;
  transition: width var(--dock-motion);
}

.has-clip-background .fs-dock {
  position: absolute;
  left: 50%;
  bottom: 50%;
  translate: -50% 50%;
  transition: left var(--dock-motion), bottom var(--dock-motion), translate var(--dock-motion), width var(--dock-motion);
}
.has-clip-background.with-queue .fs-dock { position: static; translate: none; }
.clip-peek .fs-dock {
  width: min(360px, 78vw, 47vh);
  left: clamp(20px, 3vw, 48px);
  bottom: clamp(20px, 4vh, 52px);
  translate: 0 0;
}
.clip-peek .fs-art { order: 1; }
.clip-idle .fs-dock {
  width: clamp(96px, 10vw, 152px);
  bottom: clamp(20px, 4vh, 52px);
  left: clamp(20px, 3vw, 48px);
  translate: 0 0;
  gap: 0;
}
.has-clip-background .fs-details { display: contents; }
.clip-idle .fs-dock .fs-meta, .clip-idle .fs-dock .fs-progress {
  visibility: hidden;
  height: 0;
  overflow: hidden;
}
.clip-idle .fs-player-actions { opacity: 0; pointer-events: none; }
.clip-idle .fs-player-actions > * { pointer-events: none; }
html.no-motion .fs-dock, html.no-motion .fs-dock .fs-art { transition: none; }

.fs-dock .fs-meta,
.fs-dock .fs-progress { width: 100%; max-width: 100%; }

@media (prefers-reduced-motion: reduce) {
  .fs-dock,
  .fs-dock .fs-art { transition: none; }
}
</style>
