<template>
  <div
    class="player-bar"
    :class="{ 'player-edit': editMode, 'player-compact': compact, 'player-auto-meta': ui.settings.playerMetaWidth === 260 }"
    :style="artAccent ? { '--player-art-accent': artAccent } : undefined"
    @contextmenu.prevent="toggleEdit"
  >
    <template v-if="editMode">
      <div
        class="pe-grip pe-grip-top"
        title="Тяни вверх или вниз — высота плеера"
        @pointerdown="startResize('height', $event)"
      />
      <div
        class="pe-grip pe-grip-meta"
        title="Тяни влево или вправо — ширина блока с треком"
        @pointerdown="startResize('meta', $event)"
      />

      <PlayerEditor />
    </template>
    <div class="player-left">
      <button
        type="button"
        class="cover player-cover"
        :disabled="!player.current"
        aria-label="Открыть большой плеер"
        @click="player.openFullscreen()"
        @contextmenu.prevent="openAlbum"
      >
        <div class="player-cover-hover">
          <Icon name="expand" :size="16" />
        </div>
        <Transition name="pb-cover">
          <img
            v-if="player.current?.cover_url"
            :key="player.current.cover_url"
            loading="lazy"
            decoding="async"
            :src="player.current.cover_url"
            alt=""
          />
          <Icon v-else name="note" :size="18" class="faint" />
        </Transition>
      </button>

      <div class="player-meta">
        <div class="player-title-row">
          <Transition name="pb-swap" mode="out-in">
            <span
              :key="displayTitle"
              class="ellipsis t-13 w-600 player-title-text"
              :class="{ 'player-title-link': Boolean(trackTarget) }"
              :title="trackTargetHint ? `${displayTitle}\n${trackTargetHint}` : displayTitle"
              @click="openTrackSource"
            >
              {{ displayTitle }}
            </span>
          </Transition>
          <AiTag :show="isAiCurrent" />
          <span v-if="showCensorBadge" class="censor-tag">
            без цензуры
            <q-tooltip>
              Оригинальный трек заменён на версию без цензуры из базы
              FckCensorData
            </q-tooltip>
          </span>
          <span v-else-if="showOriginalBadge" class="censor-tag muted">
            с цензурой
            <q-tooltip>
              Играет версия с Яндекс Музыки. Версию без цензуры можно вернуть в
              меню трека.
            </q-tooltip>
          </span>
          <button
            v-if="player.current"
            type="button"
            class="pb-dots"
            aria-label="Действия с треком"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
            <q-tooltip>Действия с треком</q-tooltip>
            <TrackMenu :track="player.current" />
          </button>
          <ClipBackgroundControl v-if="player.current" :track="player.current" :active="!player.fullscreen && !player.showLyrics && !editMode" open-player />
        </div>
        <div class="dim t-12 ellipsis">
          <Transition name="pb-swap" mode="out-in">
            <ArtistsLine
              v-if="player.current"
              :key="player.current.id"
              :artists="player.current.artists"
              :limit="2"
            />
          </Transition>
        </div>
      </div>

      <div
        v-if="leftButtons.length || editMode"
        class="player-zone player-zone-left"
        :data-zone-label="editMode ? 'Слева' : null"
        @dragover.prevent="onZoneOver('left', $event)"
        @dragleave="onZoneLeave($event)"
        @drop.prevent="onZoneDrop('left', $event)"
      >
        <template v-for="(id, index) in leftButtons" :key="id">
          <i v-if="caretAt('left', index)" class="pe-caret" />
          <span
            class="pe-item"
            :class="{ dragging: dragId === id }"
            :draggable="editMode"
            @dragstart="startDrag(id, $event)"
            @dragend="endDrag()"
          >
            <PlayerButton :id="id" />
          </span>
        </template>
        <i v-if="caretAt('left', leftButtons.length)" class="pe-caret" />
      </div>
    </div>

    <div class="player-center">
      <div
        class="player-controls"
        :data-zone-label="editMode ? 'Центр' : null"
        @dragover.prevent="onZoneOver('center', $event)"
        @dragleave="onZoneLeave($event)"
        @drop.prevent="onZoneDrop('center', $event)"
      >
        <template v-for="(id, index) in centerButtons" :key="id">
          <i v-if="caretAt('center', index)" class="pe-caret" />
          <span
            class="pe-item"
            :class="{ dragging: dragId === id }"
            :draggable="editMode"
            @dragstart="startDrag(id, $event)"
            @dragend="endDrag()"
          >
            <PlayerButton :id="id" />
          </span>
        </template>
        <i v-if="caretAt('center', centerButtons.length)" class="pe-caret" />
      </div>

      <div class="player-progress">
        <div class="faint t-11 player-time">
          {{ formatDuration(seekValue * 1000) }}
        </div>
        <div class="player-timeline">
          <div v-if="showSpectrum" class="player-spectrum" aria-hidden="true">
            <canvas ref="vizCanvas" class="player-visualizer" />
          </div>
          <q-slider
            class="col"
            aria-label="Позиция воспроизведения"
            :model-value="seekValue"
            :min="0"
            :max="Math.max(player.duration, 1)"
            :step="1"
            dense
            color="primary"
            @update:model-value="onSeekInput"
            @change="onSeekCommit"
          />
        </div>
        <div class="faint t-11 player-time">
          {{ formatDuration(player.duration * 1000) }}
        </div>
      </div>
    </div>

    <div
      class="player-right"
      :data-zone-label="editMode ? 'Справа' : null"
      @dragover.prevent="onZoneOver('right', $event)"
      @dragleave="onZoneLeave($event)"
      @drop.prevent="onZoneDrop('right', $event)"
    >
      <button v-if="overflowButtons.length" type="button" class="icon-btn" aria-label="Ещё действия плеера">
        <Icon name="more" :size="18" />
        <q-menu class="player-overflow" anchor="top right" self="bottom right" :offset="[0, 8]">
          <div class="player-overflow-actions">
            <PlayerButton v-for="id in overflowButtons" :key="id" :id="id" />
          </div>
        </q-menu>
      </button>
      <template v-for="(id, index) in rightButtons" :key="id">
        <i v-if="caretAt('right', index)" class="pe-caret" />
        <span
          class="pe-item"
          :class="{ dragging: dragId === id }"
          :draggable="editMode"
          @dragstart="startDrag(id, $event)"
          @dragend="endDrag()"
        >
          <PlayerButton :id="id" />
        </span>
      </template>
      <i v-if="caretAt('right', rightButtons.length)" class="pe-caret" />
    </div>
  </div>
</template>

<script setup lang="ts">
import ClipBackgroundControl from '@/components/clips/ClipBackgroundControl.vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useQuasar } from "quasar";
import { useRouter } from "vue-router";
import ArtistsLine from "@/components/ArtistsLine.vue";
import AiTag from "@/components/AiTag.vue";
import Icon from "@/components/Icon.vue";
import PlayerButton from "@/components/player/PlayerButton.vue";
import PlayerEditor from "@/components/player/PlayerEditor.vue";
import TrackMenu from "@/components/TrackMenu.vue";
import { useVisualizer } from "@/composables/useVisualizer";
import { getCoverPalette } from "@/lib/coverPalette";
import { formatDuration } from "@/lib/format";
import { ensureAiArtists, isAiArtist } from "@/lib/aiTag";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";
import type { PlayerButtonId, PlayerZone } from "@/stores/ui/index";
import { useUiStore } from "@/stores/ui/index";

const router = useRouter();
const player = usePlayerStore();
const library = useLibraryStore();
const ui = useUiStore();

const vizCanvas = ref<HTMLCanvasElement | null>(null);
const artAccent = ref('');

watch(() => player.current?.cover_url, async (cover, _, onCleanup) => {
  let current = true;
  onCleanup(() => { current = false; });
  if (!cover) { artAccent.value = ''; return; }
  const palette = await getCoverPalette(cover);
  if (current) artAccent.value = palette?.accent ?? '';
}, { immediate: true });

const primaryArtistId = computed(
  () => player.current?.artists?.[0]?.id ?? null,
);
const isAiCurrent = computed(() => isAiArtist(primaryArtistId.value));
const displayTitle = computed(
  () => player.current?.title || "Ничего не играет",
);
const showCensorBadge = computed(
  () => ui.settings.censorBadge && player.censorReplaced,
);

const showOriginalBadge = computed(
  () =>
    ui.settings.censorBadge && !player.censorReplaced && player.censorAvailable,
);

const trackTarget = computed(() => {
  const track = player.current;
  if (!track) return null;
  if (track.album_id) return `/album/${track.album_id}`;
  const artistId = track.artists?.[0]?.id;
  return artistId ? `/artist/${artistId}/tracks` : null;
});

const trackTargetHint = computed(() => {
  if (!trackTarget.value) return "";
  return player.current?.album_id
    ? "Перейти к альбому"
    : "Перейти к трекам артиста";
});

function openTrackSource() {
  if (trackTarget.value) void router.push(trackTarget.value);
}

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

const handledDislike = new Set<string>();

watch(
  () => player.current?.id,
  (id) => {
    if (!id) return;
    if (primaryArtistId.value) ensureAiArtists([primaryArtistId.value]);
  },
  { immediate: true },
);

watch(
  () => [player.current?.id ?? null, isAiCurrent.value] as const,
  ([id, ai]) => {
    if (!id || !ai) return;
    if (!ui.settings.autoDislikeAi) return;
    if (handledDislike.has(id)) return;
    handledDislike.add(id);
    void player.dislike();
  },
);

const screen = useQuasar().screen;
const compact = computed(() => screen.width <= 1080 && !ui.settings.playerEditMode);
const leftButtons = computed(() => compact.value ? [] : ui.playerZoneButtons("left"));
const overflowButtons = computed(() => compact.value ? [
  ...ui.playerZoneButtons("left"),
  ...ui.playerZoneButtons("right").filter(id => id !== 'volume'),
] : []);
const centerButtons = computed(() => ui.playerZoneButtons("center"));
const rightButtons = computed(() => ui.playerZoneButtons("right").filter(id => !compact.value || id === 'volume'));

const editMode = computed(() => ui.settings.playerEditMode);
const showSpectrum = computed(() =>
  Boolean(player.current && ui.settings.playerVisualizer && ui.settings.animations && !editMode.value),
);
useVisualizer(vizCanvas, () => showSpectrum.value, { bars: 52, mode: "trace" });
const dragId = ref<PlayerButtonId | null>(null);
const overZone = ref<PlayerZone | null>(null);
const overIndex = ref(-1);

function toggleEdit() {
  ui.togglePlayerEdit();
}

function zoneList(zone: PlayerZone): PlayerButtonId[] {
  if (zone === "left") return leftButtons.value;
  if (zone === "center") return centerButtons.value;
  if (zone === "right") return rightButtons.value;
  return [];
}

function slotAt(container: HTMLElement, clientX: number): number {
  const items = Array.from(container.querySelectorAll<HTMLElement>(".pe-item"));
  let slot = 0;
  for (const el of items) {
    const box = el.getBoundingClientRect();
    if (clientX >= box.left + box.width / 2) slot += 1;
  }
  return slot;
}

function caretAt(zone: PlayerZone, index: number): boolean {
  return editMode.value && overZone.value === zone && overIndex.value === index;
}

function startDrag(id: PlayerButtonId, event: DragEvent) {
  dragId.value = id;
  event.dataTransfer?.setData("text/plain", id);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
}

function endDrag() {
  dragId.value = null;
  overZone.value = null;
  overIndex.value = -1;
}

function onZoneOver(zone: PlayerZone, event: DragEvent) {
  if (!editMode.value) return;
  const box = event.currentTarget as HTMLElement | null;
  if (!box) return;
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  overZone.value = zone;
  overIndex.value = slotAt(box, event.clientX);
}

function onZoneLeave(event: DragEvent) {
  const box = event.currentTarget as HTMLElement | null;
  const to = event.relatedTarget as Node | null;
  if (box && to && box.contains(to)) return;
  overZone.value = null;
  overIndex.value = -1;
}

function onZoneDrop(zone: PlayerZone, event: DragEvent) {
  const dropped = event.dataTransfer?.getData("text/plain") as
    PlayerButtonId | undefined;
  const id = dragId.value ?? (dropped || null);
  const list = zoneList(zone);
  const box = event.currentTarget as HTMLElement | null;
  const slot = box ? slotAt(box, event.clientX) : list.length;
  endDrag();
  if (!id) return;

  const from = list.indexOf(id);
  ui.movePlayerButton(id, zone, from >= 0 && from < slot ? slot - 1 : slot);
}

import { playerMetaLimit } from "@/lib/playerSizing";
type ResizeKind = "height" | "meta";

let resizeKind: ResizeKind | null = null;
let startPos = 0;
let startValue = 0;
let resizeLimit = 460;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function onResizeMove(event: PointerEvent) {
  if (resizeKind === "height") {
    ui.set(
      "playerHeight",
      clamp(startValue + (startPos - event.clientY), 60, 140),
    );
  } else if (resizeKind === "meta") {
    ui.set(
      "playerMetaWidth",
      clamp(startValue + (event.clientX - startPos), 150, resizeLimit),
    );
  }
}

function onResizeUp() {
  resizeKind = null;
  window.removeEventListener("pointermove", onResizeMove);
  window.removeEventListener("pointerup", onResizeUp);
}

function startResize(kind: ResizeKind, event: PointerEvent) {
  event.preventDefault();
  resizeKind = kind;
  startPos = kind === "height" ? event.clientY : event.clientX;
  startValue =
    kind === "height" ? ui.settings.playerHeight : ui.settings.playerMetaWidth;
  if (kind === "meta") {
    const bar = (event.currentTarget as HTMLElement).closest(".player-bar") as HTMLElement;
    const css = getComputedStyle(bar);
    resizeLimit = playerMetaLimit(bar.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
    startValue = bar.querySelector(".player-left")?.getBoundingClientRect().width ?? Math.min(startValue, resizeLimit);
  }
  window.addEventListener("pointermove", onResizeMove);
  window.addEventListener("pointerup", onResizeUp);
}

onBeforeUnmount(onResizeUp);

function openAlbum() {
  const id = player.current?.album_id;
  if (id) void router.push(`/album/${id}`);
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape" || !editMode.value) return;
  event.preventDefault();
  event.stopPropagation();
  ui.cancelEdit();
}

onMounted(() => {
  player.bind();
  void library.init();
  window.addEventListener("keydown", onGlobalKeydown, true);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onGlobalKeydown, true);
});
</script>

<style scoped>
.pe-item {
  display: inline-flex;
  align-items: center;
}

.player-edit {
  outline: 1px dashed color-mix(in srgb, var(--accent) 60%, transparent);
  outline-offset: -2px;
}

.player-edit .pe-item {
  border-radius: 10px;
  cursor: grab;
  transition:
    background 0.14s ease,
    opacity 0.14s ease;
}

.player-edit .pe-item > * {
  pointer-events: none;
}

.player-edit .pe-item:hover {
  background: var(--hover);
}

.player-edit .pe-item.dragging {
  opacity: 0.4;
}

.player-edit .pe-caret {
  width: 2px;
  height: 22px;
  flex: 0 0 2px;
  align-self: center;
  border-radius: 2px;
  background: var(--accent);
  box-shadow: 0 0 6px color-mix(in srgb, var(--accent) 55%, transparent);
  pointer-events: none;
}

.player-edit .player-zone,
.player-edit .player-controls,
.player-edit .player-right {
  position: relative;
  min-width: 42px;
  min-height: 34px;
  border: 1px dashed color-mix(in srgb, var(--accent) 45%, transparent);
  border-radius: 12px;
}

.player-edit [data-zone-label]::before {
  position: absolute;
  top: -9px;
  left: 8px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--surface);
  color: var(--fg-faint);
  content: attr(data-zone-label);
  font-size: 9px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.pe-grip {
  position: absolute;
  z-index: 14;
  background: color-mix(in srgb, var(--accent) 55%, transparent);
}

.pe-grip-top {
  top: 0;
  left: 0;
  width: 100%;
  height: 5px;
  cursor: ns-resize;
}

.pe-grip-meta {
  top: 20%;
  left: calc(var(--player-pad, 18px) + min(var(--player-meta-width, 260px), (100% - 2 * var(--player-pad, 18px)) * .36));
  width: 5px;
  height: 60%;
  border-radius: 3px;
  cursor: ew-resize;
}

.pe-hint {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-2);
  box-shadow: var(--shadow-strong, 0 10px 28px rgba(0, 0, 0, 0.45));
  color: var(--fg-dim);
  font-size: 11px;
  transform: translateX(-50%);
  white-space: nowrap;
}

.pe-btn {
  padding: 3px 8px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: transparent;
  color: var(--fg);
  font: inherit;
  cursor: pointer;
}

.pe-btn.accent {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}

.player-title-link {
  cursor: pointer;
}

.player-title-link:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.censor-tag.muted {
  border-color: var(--line);
  background: rgba(255, 255, 255, 0.06);
  color: var(--fg-dim);
}

.censor-tag {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  padding: 0 5px;
  border: 1px solid var(--accent, #fa2d48);
  border-radius: 4px;
  background: rgba(250, 45, 72, 0.12);
  color: var(--accent, #fa2d48);
  font-size: 10px;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0.02em;
  white-space: nowrap;
  vertical-align: middle;
  flex: 0 0 auto;
  cursor: default;
}
</style>
