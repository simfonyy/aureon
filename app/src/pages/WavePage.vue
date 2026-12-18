<template>
  <q-page class="wave-page">
    <div class="wave-scroll">
      <div class="wave-content">
        <div class="wave-stations">
          <button
            v-show="canScrollLeft"
            type="button"
            class="wave-stations-arrow left"
            aria-label="Прокрутить влево"
            @click="scrollStations(-1)"
          >
            <Icon name="chevronLeft" :size="15" />
          </button>

          <nav
            ref="chipsEl"
            class="wave-chips"
            :class="{
              dragging,
              'edge-left': canScrollLeft,
              'edge-right': canScrollRight,
            }"
            @pointerdown="onDragStart"
            @wheel="onChipsWheel"
            @scroll="updateEdges"
          >
            <button
              v-for="item in stations"
              :key="stationKey(item)"
              type="button"
              class="wave-chip"
              :aria-pressed="isActiveStation(item)"
              :class="{ on: isActiveStation(item) }"
              @click="onChipClick(item)"
            >
              <Icon v-if="isActiveStation(item)" name="wave" :size="15" />{{ item.name }}
            </button>
          </nav>

          <button
            v-show="canScrollRight"
            type="button"
            class="wave-stations-arrow right"
            aria-label="Прокрутить вправо"
            @click="scrollStations(1)"
          >
            <Icon name="chevronRight" :size="15" />
          </button>
        </div>
        <div class="wave-deck" :class="{ 'wave-ready': !hasCurrent }">
          <div class="wave-playing">
            <header class="wave-hero" :class="{ 'wave-intro': !hasCurrent && !ui.settings.economyMode }"
              :style="hasCurrent ? coverStyle : undefined" :data-wave-interactive="!hasCurrent ? '' : undefined">
              <WaveArtwork v-if="!hasCurrent && !ui.settings.economyMode"
                :animated="ui.motionEnabled" :playing="false" :suspended="player.fullscreen || player.showLyrics" />
              <div class="wave-hero-body">
                <div v-if="hasCurrent && player.current" :key="player.current.id" class="wave-current">
                  <button type="button" class="wave-hero-art" aria-label="Открыть плеер" @click="player.openFullscreen()">
                    <img v-if="coverUrl" :key="coverUrl" :src="coverUrl" alt="" decoding="async" @error="onCoverError" />
                    <Icon v-else name="wave" :size="24" />
                    <span class="wave-zoom" aria-hidden="true"><Icon name="expand" :size="17" /></span>
                    <TrackMenu context-menu :track="player.current" />
                  </button>
                  <div class="wave-caption">
                    <h1 :title="currentTitle">{{ currentTitle }}</h1>
                    <p class="wave-hero-sub">
                      <ArtistsLine :artists="player.current.artists" :limit="3" />
                    </p>
                  </div>
                  <button class="wave-ic" type="button" aria-label="Действия с треком">
                    <Icon name="more" :size="19" />
                    <TrackMenu :track="player.current" />
                  </button>
                </div>
                <h1 v-else>Моя волна</h1>

                <div class="wave-hero-row">
                  <button type="button" class="wave-play" :aria-busy="waitingForWave && player.playRequested" :disabled="applying && !waitingForWave" @click="onPrimary">
                    <q-spinner v-if="waitingForWave && player.playRequested" size="15px" />
                    <Icon v-else :name="primaryIcon" :size="16" />
                    <span>{{ primaryLabel }}</span>
                  </button>

                  <template v-if="hasCurrent">
                    <button
                      type="button"
                      class="wave-ic"
                      :title="liked ? 'Убрать лайк' : 'Нравится'"
                      :aria-pressed="liked"
                      @click="player.like()"
                    >
                      <FeedbackHeart :active="liked" :size="19" />
                    </button>
                    <button
                      type="button"
                      class="wave-ic"
                      title="Не нравится"
                      @click="player.dislike()"
                    >
                      <Icon name="heartOff" :size="19" />
                    </button>
                    <button
                      type="button"
                      class="wave-ic"
                      title="Следующий"
                      @click="player.next(false)"
                    >
                      <Icon name="next" :size="19" />
                    </button>
                  </template>
                </div>
              </div>
            </header>

            <section v-if="settingsGroups.length" class="wave-settings">
              <button type="button" class="wave-disclosure" aria-controls="wave-filter-options" :aria-expanded="filtersOpen" @click="toggleFilters"><Icon name="tune" :size="17" /><span>{{ settingsSummary || 'Параметры волны' }}</span><Icon name="chevronDown" :size="14" /></button>
              <div id="wave-filter-options" ref="filtersPanel" class="wave-reveal" :class="{ expanded: filtersOpen }" :inert="!filtersOpen"><div class="wave-reveal-inner">
              <div
                v-for="group in settingsGroups"
                :key="group.key"
                class="wave-settings-row"
              >
                <span class="wave-settings-label">{{ group.label }}</span>
                <div class="settings-choice">
                  <button
                    v-for="option in group.options"
                    :key="option.value"
                    type="button"
                    :class="{ on: group.current === option.value }"
                    :aria-pressed="group.current === option.value"
                    :disabled="applying || player.loading"
                    @click="applySetting(group.key, option.value)"
                  >
                    {{ option.name }}
                  </button>
                </div>
              </div>
              </div></div>
            </section>

          </div>
          <section v-if="hasCurrent" class="wave-list">
            <h3><button type="button" class="wave-disclosure" aria-controls="wave-upcoming" :aria-expanded="queueOpen" @click="queueOpen = !queueOpen"><span>Дальше в волне</span><Icon name="chevronDown" :size="14" /></button></h3>
            <div id="wave-upcoming" class="wave-reveal" :class="{ expanded: queueOpen }" :inert="!queueOpen">
            <TransitionGroup tag="div" name="wave-next" class="wave-reveal-inner" :css="ui.motionEnabled">
            <p v-if="!queueWindow.length" key="waiting" class="wave-empty">Ждём следующую подборку</p>
            <div
              v-for="item in queueWindow"
              :key="`${item.track.id}-${item.index}`"
              class="wave-item"
              @click="jumpTo(item.index)"
            >
              <span class="wave-number" aria-hidden="true">{{ item.index - player.index }}</span>
              <span class="wave-item-art">
                <CoverThumb
                  v-if="item.track.cover_url"
                  :src="item.track.cover_url"
                  loading="lazy"
                />
                <Icon v-else name="note" :size="14" class="faint" />
                <span class="wave-item-play"><Icon name="play" :size="17" /></span>
              </span>
              <span class="wave-item-copy">
                <button type="button" class="wave-item-title" @click.stop="jumpTo(item.index)">{{ item.track.title }}</button>
                <span class="wave-item-sub">
                  <ArtistsLine :artists="item.track.artists" :limit="2" />
                </span>
              </span>
              <span v-if="item.track.duration_ms" class="wave-duration">{{ formatDuration(item.track.duration_ms) }}</span>
              <button type="button" class="wave-more" :aria-label="'Действия с треком ' + item.track.title" @click.stop>
                <Icon name="more" :size="17" /><TrackMenu :track="item.track" />
              </button>
              <TrackMenu :context-menu="true" :track="item.track" />
            </div>
            </TransitionGroup>
            </div>
          </section>

        </div>
        <p v-if="errorText" class="wave-notice">
          {{ errorText }}
          <button type="button" @click="refresh">Обновить</button>
        </p>


      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import FeedbackHeart from '@/components/creative/FeedbackHeart.vue';
import { useLibraryStore } from '@/stores/library';
import { useUiStore } from '@/stores/ui';
import { useCoverPalette } from '@/composables/useCoverPalette';
import { largeCoverUrl, thumbnailUrl } from '@/lib/coverArtwork';
import { formatDuration } from '@/lib/format';
import { useRoute } from "vue-router";
import { api } from "@/api/client";
import { Notify } from "quasar";
import type { StationInfo, WheelItem } from "@/api/types";
import CoverThumb from '@/components/CoverThumb.vue';
import Icon from "@/components/Icon.vue";
import ArtistsLine from "@/components/ArtistsLine.vue";
import TrackMenu from "@/components/TrackMenu.vue";
import { readCache, swr } from "@/lib/cache";
import { usePlayerStore } from "@/stores/player/index";

const WaveArtwork = defineAsyncComponent(() => import('@/components/home/WaveArtwork.vue'));
const DEFAULT_STATION = "user:onyourwave";

function station(id: string, name: string): WheelItem {
  return {
    id,
    kind: "wave",
    name,
    description: null,
    cover_url: null,
    color: null,
    station: id,
    artists: [],
  };
}

const FALLBACK_STATIONS: WheelItem[] = [
  station(DEFAULT_STATION, "Моя волна"),
  station("personal:collection", "Коллекция"),
  station("mood:all", "По настроению"),
  station("genre:all", "По жанру"),
  station("activity:all", "Под занятие"),
];

const route = useRoute();
const ui = useUiStore();
const player = usePlayerStore();
const library = useLibraryStore();
const liked = computed(() => !!player.current && library.liked(player.current.id));
const filtersOpen = ref(!player.waveActive && route.query.filters !== '1');
const filtersPanel = ref<HTMLElement>();
async function toggleFilters() {
  filtersOpen.value = !filtersOpen.value;
  if (!filtersOpen.value) return;
  await nextTick();
  const panel = filtersPanel.value;
  if (!panel) return;
  await Promise.allSettled(panel.getAnimations().map(animation => animation.finished));
  if (filtersOpen.value && panel.isConnected) {
    panel.scrollIntoView({ block: 'nearest', behavior: document.documentElement.classList.contains('no-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
}
const queueOpen = ref(true);

const items = ref<WheelItem[]>([]);
const pinnedWaves = ref<WheelItem[]>([]);
const loadError = ref<string | null>(null);
const info = ref<StationInfo | null>(null);
const applying = ref(false);

type SettingKey = "moodEnergy" | "diversity" | "language";

const settingsGroups = computed(() => {
  const data = info.value;
  if (!data) return [];
  const groups: Array<{
    key: SettingKey;
    label: string;
    current: string | null;
    options: Array<{ value: string; name: string }>;
  }> = [
    {
      key: "moodEnergy",
      label: "Настроение",
      current: data.mood_energy,
      options: data.moods,
    },
    {
      key: "diversity",
      label: "Разнообразие",
      current: data.diversity,
      options: data.diversities,
    },
    {
      key: "language",
      label: "Язык",
      current: data.language,
      options: data.languages,
    },
  ];
  return groups.filter((group) => group.options.length > 1);
});

watch([() => route.query.filters, () => settingsGroups.value.length], ([requested, count]) => {
  if (requested === '1' && count && !filtersOpen.value) void toggleFilters();
}, { flush: 'post' });

const settingsSummary = computed(() => settingsGroups.value
  .map(group => group.options.find(option => option.value === group.current)?.name)
  .filter(name => name && !/^любо(й|е|ая)$/i.test(name)).join(" · "));

const activeStation = computed(() => player.isWave ? player.stationId ?? DEFAULT_STATION : DEFAULT_STATION);
const activeStationKey = computed(() => seedKey(activeStation.value, player.isWave ? player.stationSeeds : undefined));
let settingsRequest = 0;

watch([activeStation, activeStationKey], async ([station]) => {
  const request = ++settingsRequest;
  info.value = null;
  applying.value = false;
  try {
    const details = await api.stationInfo(station);
    if (request === settingsRequest) info.value = details;
  } catch {
    if (request === settingsRequest) info.value = null;
  }
}, { immediate: true });

async function applySetting(key: SettingKey, value: string) {
  const current = info.value;
  if (!current || applying.value || player.loading || current.id !== activeStation.value) return;
  const settings = {
    moodEnergy: current.mood_energy,
    diversity: current.diversity,
    language: current.language,
  };
  if (settings[key] === value && !player.waveError) return;
  settings[key] = value;
  const request = ++settingsRequest;
  applying.value = true;
  try {
    const result = await api.setStationSettings({ station: current.id, ...settings });
    if (request !== settingsRequest) return;
    if (!result.ok) throw new Error();
    const saved = await api.stationInfo(current.id);
    if (request !== settingsRequest) return;
    info.value = saved;
    if (
      (settings.moodEnergy !== null && saved.mood_energy !== settings.moodEnergy) ||
      (settings.language !== null && saved.language !== settings.language) ||
      (settings.diversity !== null && saved.diversity !== settings.diversity)
    ) throw new Error();
    await player.startWave(current.id, player.isWave ? player.stationName || undefined : undefined, saved.filters, player.isWave ? player.stationSeeds : []);
  } catch {
    if (request === settingsRequest) Notify.create({ message: "Не удалось применить настройки волны" });
  } finally {
    if (request === settingsRequest) applying.value = false;
  }
}

const stations = computed(() => {
  const wheel = items.value.filter((item) => item?.kind === "wave");
  const list = wheel.length ? wheel : FALLBACK_STATIONS;
  const personal = list.find((item) => stationKey(item) === stationKey(FALLBACK_STATIONS[0])) ?? FALLBACK_STATIONS[0];
  const unique = new Map<string, WheelItem>();
  for (const item of [personal, ...pinnedWaves.value, ...list]) {
    const key = stationKey(item);
    if (!unique.has(key)) unique.set(key, item);
  }
  return [...unique.values()];
});

const hasCurrent = computed(() => player.waveActive);
const errorText = computed(() => player.waveError || loadError.value);

const currentTitle = computed(() => player.current?.title ?? "");
const artwork = computed(() => hasCurrent.value ? player.current?.cover_url || '' : '');
const { style: coverStyle } = useCoverPalette(artwork);
const coverFailed = ref('');
const coverUrl = computed(() => {
  const original = artwork.value;
  const large = ui.settings.economyMode ? thumbnailUrl(original, 400) : largeCoverUrl(original, 600);
  if (coverFailed.value === original) return '';
  return coverFailed.value === large ? original : large;
});
function onCoverError(event: Event) {
  const src = (event.currentTarget as HTMLImageElement).getAttribute('src');
  if (src && src === coverUrl.value) coverFailed.value = src;
}
watch(artwork, () => { coverFailed.value = ''; });


const waitingForWave = computed(() => Boolean(player.pendingStation) || (hasCurrent.value && player.loading));
const primaryIcon = computed(() => (hasCurrent.value || waitingForWave.value) && player.playRequested ? "pause" : "play");
const primaryLabel = computed(() => {
  if (!hasCurrent.value && !waitingForWave.value) return "Запустить";
  return player.playRequested ? "Пауза" : "Продолжить";
});

const queueWindow = computed(() => {
  if (!hasCurrent.value) return [];
  const start = player.index + 1;
  return player.queue.slice(start, start + 5).map((track, offset) => ({ track, index: start + offset }));
});

function stationIdOf(item: WheelItem | undefined): string {
  if (!item) return DEFAULT_STATION;
  return item.station || item.id || DEFAULT_STATION;
}

function seedKey(stationId: string, seeds?: string[]) {
  return JSON.stringify(seeds?.length ? [...seeds].sort() : [stationId]);
}

function stationKey(item: WheelItem) {
  return seedKey(stationIdOf(item), item.seeds);
}

function isActiveStation(item: WheelItem): boolean {
  return stationKey(item) === activeStationKey.value;
}

function onPrimary() {
  if (!hasCurrent.value && !waitingForWave.value) void player.startWave(activeStation.value);
  else player.toggle();
}

function playStation(item: WheelItem) {
  if (applying.value) {
    ++settingsRequest;
    applying.value = false;
  }
  void player.startWave(stationIdOf(item), item.name, undefined, item.seeds);
}

const chipsEl = ref<HTMLElement | null>(null);
const dragging = ref(false);
const canScrollLeft = ref(false);
const canScrollRight = ref(false);

let activePointer: number | null = null;
let startX = 0;
let startScroll = 0;
let travelled = 0;
let lastX = 0;
let lastAt = 0;
let velocity = 0;
let glideFrame = 0;

function updateEdges() {
  const el = chipsEl.value;
  if (!el) return;
  const max = el.scrollWidth - el.clientWidth;
  canScrollLeft.value = el.scrollLeft > 4;
  canScrollRight.value = max > 4 && el.scrollLeft < max - 4;
}

function stopGlide() {
  if (glideFrame) cancelAnimationFrame(glideFrame);
  glideFrame = 0;
}

function glide() {
  const el = chipsEl.value;
  if (!el) return stopGlide();
  velocity *= 0.93;
  if (Math.abs(velocity) < 0.2) return stopGlide();
  el.scrollLeft -= velocity;
  updateEdges();
  glideFrame = requestAnimationFrame(glide);
}

function onDragMove(event: PointerEvent) {
  const el = chipsEl.value;
  if (!el || event.pointerId !== activePointer) return;
  const shift = event.clientX - startX;
  if (!dragging.value && Math.abs(shift) > 4) dragging.value = true;
  if (!dragging.value) return;
  travelled = Math.abs(shift);
  el.scrollLeft = startScroll - shift;
  const elapsed = event.timeStamp - lastAt;
  if (elapsed > 0) velocity = ((event.clientX - lastX) / elapsed) * 16;
  lastX = event.clientX;
  lastAt = event.timeStamp;
  updateEdges();
}

function onDragEnd(event: PointerEvent) {
  if (activePointer !== null && event.pointerId !== activePointer) return;
  window.removeEventListener("pointermove", onDragMove);
  window.removeEventListener("pointerup", onDragEnd);
  window.removeEventListener("pointercancel", onDragEnd);
  activePointer = null;
  if (ui.motionEnabled && dragging.value && Math.abs(velocity) > 0.6) glide();
  window.setTimeout(() => {
    dragging.value = false;
    travelled = 0;
  }, 0);
  updateEdges();
}

function onDragStart(event: PointerEvent) {
  const el = chipsEl.value;
  if (!el || event.button !== 0) return;
  if (el.scrollWidth <= el.clientWidth) return;
  stopGlide();
  activePointer = event.pointerId;
  startX = event.clientX;
  lastX = event.clientX;
  lastAt = event.timeStamp;
  startScroll = el.scrollLeft;
  travelled = 0;
  velocity = 0;
  window.addEventListener("pointermove", onDragMove);
  window.addEventListener("pointerup", onDragEnd);
  window.addEventListener("pointercancel", onDragEnd);
}

function onChipClick(item: WheelItem) {
  if (travelled > 6) return;
  playStation(item);
}

function onChipsWheel(event: WheelEvent) {
  const el = chipsEl.value;
  if (!el || el.scrollWidth <= el.clientWidth) return;
  const shift =
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : event.deltaY;
  if (!shift) return;
  event.preventDefault();
  stopGlide();
  el.scrollLeft += shift;
  updateEdges();
}

function scrollStations(direction: number) {
  const el = chipsEl.value;
  if (!el) return;
  stopGlide();
  el.scrollBy({
    left: direction * Math.max(180, el.clientWidth * 0.8),
    behavior: ui.motionEnabled && !matchMedia('(prefers-reduced-motion: reduce)').matches ? "smooth" : "instant",
  });
  window.setTimeout(updateEdges, 340);
}

function jumpTo(index: number) {
  const queue = player.queue ?? [];
  if (index < 0 || index >= queue.length) return;
  player.index = index;
  void player.loadCurrent();
}

async function load() {
  const cached = readCache<WheelItem[]>("wave.wheel");
  if (cached?.length) items.value = cached;
  await swr<WheelItem[]>("wave.wheel", () => api.wheel(), {
    onData: (data) => {
      if (Array.isArray(data)) items.value = data;
      loadError.value = null;
    },
    onError: () => {
      if (!items.value.length) {
        loadError.value = "Не удалось загрузить список станций";
      }
    },
  });
}

function refresh() {
  loadError.value = null;
  void load();
  void loadPinnedWaves();
}

let pinsRequest = 0;
async function loadPinnedWaves() {
  const request = ++pinsRequest;
  const pins = await api.pinnedWaves().catch(() => null);
  if (request === pinsRequest && Array.isArray(pins)) pinnedWaves.value = pins;
}

let chipsResize: ResizeObserver | null = null;

watch(stations, () => {
  void nextTick(updateEdges);
});

onMounted(() => {
  void load();
  void loadPinnedWaves();

  void nextTick(() => {
    updateEdges();
    const el = chipsEl.value;
    if (el && typeof ResizeObserver !== "undefined") {
      chipsResize = new ResizeObserver(updateEdges);
      chipsResize.observe(el);
    }
  });
  window.addEventListener("resize", updateEdges);
});

onBeforeUnmount(() => {
  ++pinsRequest;
  ++settingsRequest;
  stopGlide();
  chipsResize?.disconnect();
  chipsResize = null;
  window.removeEventListener("resize", updateEdges);
  window.removeEventListener("pointermove", onDragMove);
  window.removeEventListener("pointerup", onDragEnd);
  window.removeEventListener("pointercancel", onDragEnd);
});
</script>
