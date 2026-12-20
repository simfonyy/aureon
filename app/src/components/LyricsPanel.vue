<template>
  <div
    ref="root"
    class="lyrics-wrap"
    :data-fx-status="fx.status"
    :data-fx-events="fx.events.length"
    :class="{ 'lyrics-fs': player.lyricsFullscreen, glow: s.glow, 'has-queue': showQueue, 'lyrics-still': !motionAllowed, 'has-video-background': clipReady, 'clip-subtitles': clipReady && synced && !searchText && !clipBrowsing }"
    :style="visualStyle"
    :data-clip-position="ui.settings.clipLyricsPosition"
    :data-clip-font="ui.settings.clipLyricsFont"
  >
    <LyricsBackdrop v-if="!ui.settings.economyMode" :cover="coverUrl" :mode="s.backdrop" :blur="s.backgroundBlur" :opacity="s.backgroundOpacity" :motion="motionAllowed" />
    <MusicClipBackdrop v-if="ui.videoBackgroundEnabled" class="lyrics-clip-backdrop" :track="player.current" :enabled="ui.videoBackgroundEnabled" :blur-px="ui.settings.musicVideoBlur" :active="player.showLyrics && !player.fullscreen && !player.loading" :position="player.progress" :playing="player.isPlaying" :playback-rate="player.playbackRate" :pending-resume="player.pendingResume" :alignment-allowed="!player.censorReplaced && !player.playingLocal" @ready="clipBackgroundReady" @loading="clipAligning = $event" @error="clipError" />

    <header class="lyrics-navigation" :class="{ 'tools-below': !ui.settings.lyricsToolsInline }" @mousedown.self="startWindowDrag">
      <ListeningTabs lyrics :queue="showQueue" @toggle-queue="showQueue = !showQueue" />
      <label class="lyrics-search"><Icon name="search" :size="16" /><input v-model="searchText" type="search" placeholder="Найти в тексте…" aria-label="Найти в тексте" @keydown.enter.prevent="findNext" /><span v-if="searchText" aria-live="polite">{{ searchMatches.length ? `${searchMatchIndex + 1}/${searchMatches.length}` : '0' }}</span></label>
      <WindowControls v-if="player.lyricsFullscreen || clipReady" :exit-fullscreen="nativeFullscreen ? exitFullscreen : undefined" />
      <div v-if="!artworkVisible" class="lyrics-track">
        <div class="cover lyrics-mini-cover">
          <img
            v-if="coverUrl"
            loading="lazy"
            decoding="async"
            :src="coverUrl"
          />
          <Icon v-else name="note" :size="16" class="faint" />
        </div>
        <div style="min-width: 0">
          <div class="t-13 w-600 ellipsis lyrics-link" @click="openAlbum">
            {{ player.current?.title || "Текст песни" }}
          </div>
          <div class="lyrics-subtitle ellipsis lyrics-link" @click="openArtist">
            {{ artistLabel }}
          </div>
        </div>
      </div>

      <div v-if="ui.settings.lyricsShowSourcePicker && !clipReady" class="lyrics-src" role="group" aria-label="Источник текста">
        <button
          v-for="opt in sources"
          :key="opt.id"
          type="button"
          class="lyrics-src-btn"
          :class="{ on: pick === opt.id }"
          :aria-pressed="pick === opt.id"
          :disabled="!player.current"
          @click="choose(opt.id)"
        >
          {{ opt.label }}
        </button>
        <ExtraLyricsSources class="lyrics-src-btn" :model-value="pick" :disabled="!player.current" @select="choose" />
      </div>

      <div class="lyrics-tools">
        <template v-for="tool in ui.settings.lyricsToolOrder" :key="tool">
        <template v-if="tool === 'clip'">
          <ClipBackgroundControl v-if="player.current" :track="player.current" :show-hint="false" :active="player.showLyrics && !player.fullscreen" />
          <span v-if="clipAligning" class="clip-alignment-status" role="status"><q-spinner size="12px" />Загрузка клипа…</span>
        </template>
        <button v-else-if="tool === 'refresh'" type="button" class="icon-btn round" data-no-drag
          aria-label="Загрузить текст заново" @click="player.loadLyrics(true)">
          <Icon name="repeat" :size="16" />
          <q-tooltip>Загрузить текст заново</q-tooltip>
        </button>
        <button v-else-if="tool === 'menu' && player.current" type="button" class="icon-btn round" data-no-drag aria-label="Меню трека">
          <Icon name="more" :size="18" />
          <TrackMenu :track="player.current" />
        </button>
        <button
          v-else-if="tool === 'settings'" type="button" aria-label="Вид текста" :aria-expanded="showSettings"
          :aria-controls="showSettings ? 'lyrics-view-settings' : undefined"
          class="icon-btn round"
          :class="{ on: showSettings }"
          data-no-drag
          @click="showSettings = !showSettings"
        >
          <Icon name="settings" :size="17" />
          <q-tooltip>Вид текста</q-tooltip>
        </button>
        <button
          v-else-if="tool === 'fullscreen'"
          type="button"
          class="icon-btn round"
          :class="{ on: nativeFullscreen }"
          :aria-label="nativeFullscreen ? 'Выйти из полного экрана' : 'На полный экран'"
          :aria-pressed="nativeFullscreen"
          data-no-drag
          @click="toggleWindow"
        >
          <Icon
            :name="nativeFullscreen ? 'restore' : 'expand'"
            :size="15"
          />
          <q-tooltip>
            {{
              nativeFullscreen
                ? "Выйти из полного экрана"
                : "На полный экран"
            }}
          </q-tooltip>
        </button>
        <button
          v-else-if="tool === 'artwork' && coverUrl && panelWidth >= ARTWORK_MIN_WIDTH && (!showQueue || panelWidth >= 1180)"
          type="button" :aria-label="artworkVisible ? 'Скрыть обложку' : 'Показать обложку'" :aria-pressed="artworkVisible"
          class="icon-btn round"
          data-no-drag
          @click="ui.set('lyricsShowArtwork', !ui.settings.lyricsShowArtwork)"
        >
          <Icon name="album" :size="17" />
          <q-tooltip>{{ artworkVisible ? 'Скрыть обложку' : 'Показать обложку' }}</q-tooltip>
        </button>
        <button v-else-if="tool === 'close'" type="button" class="icon-btn round" data-no-drag aria-label="Закрыть текст" @click="player.toggleLyrics()">
          <Icon name="chevronDown" :size="18" />
          <q-tooltip>Закрыть текст</q-tooltip>
        </button>
        </template>
      </div>
    </header>

    <Transition name="lyrics-settings-reveal">
      <LyricsSettingsPanel
        v-if="showSettings"
        :timing-offset="synced ? timingOffset : null"
        @update:timing-offset="saveTimingOffset"
      />
    </Transition>

      <div
        class="lyrics-stage lyrics-layer"
        :class="{ 'no-artwork': !artworkVisible, 'with-queue': showQueue }"
        
      >
        <div v-show="artworkVisible" class="lyrics-artwork-column">
          <div
            class="lyrics-artwork"
            :class="{ playing: player.isPlaying && motionAllowed }"
            @click="toggleWindow"
          >
            <Transition name="lyrics-art-swap"><img :key="coverUrl" decoding="async" :src="coverUrl" alt="Обложка трека" @error="coverFailed = true" /></Transition>
          </div>
          <Transition name="lyrics-meta-swap" mode="out-in"><div :key="player.current?.id" class="lyrics-artwork-meta">
            <div class="lyrics-caption">
              <div class="lyrics-artwork-title" :title="player.current?.title">{{ player.current?.title }}</div>
              <button v-if="artistLink" type="button" class="lyrics-subtitle ellipsis" @click="openArtist">{{ artistLabel }}</button>
              <div v-else class="lyrics-subtitle ellipsis">{{ artistLabel }}</div>
            </div>
            <button type="button" class="lyrics-favorite" :aria-label="isLiked ? 'Убрать из любимых' : 'Мне нравится'" :aria-pressed="isLiked" @click.stop="toggleLike">
              <FeedbackHeart :active="isLiked" :size="21" />
            </button>
          </div>
          </Transition>
          <div v-seek-preview="player.duration" class="lyrics-seek">
            <PlaybackSlider :playing="player.isPlaying && scrubbing === null" :model-value="seekValue" :min="0" :max="Math.max(player.duration, 1)" :step="1" color="white" aria-label="Позиция воспроизведения" @update:model-value="scrubbing = Number($event ?? 0)" @change="commitSeek" />
            <div><span>{{ formatDuration(seekValue * 1000) }}</span><span><DurationToggle :position="seekValue" :duration="player.duration" /></span></div>
          </div>
          <ListeningTransport />
        </div>

        <div class="lyrics-content">
    <div
      v-if="player.lyricsLoading && !lines.length"
      class="lyrics-empty lyrics-layer"
    >
      <q-spinner size="24px" color="primary" />
      <div class="lyrics-empty-sub">Ищем текст в {{ searchingIn }}…</div>
    </div>

    <div v-else-if="!lines.length" class="lyrics-empty lyrics-layer">
      <Icon name="lyrics" :size="26" />
      <div class="lyrics-empty-title">
        {{ player.lyricsError || "Текста для этого трека нет" }}
      </div>
      <div class="lyrics-empty-sub">
        Попробуйте другой источник текста.
      </div>
      <div class="lyrics-empty-actions">
        <button
          type="button"
          class="lyrics-chip"
          @click="choose('lrclib', true)"
        >
          Искать в LRCLIB
        </button>
        <button
          type="button"
          class="lyrics-chip"
          @click="choose('genius', true)"
        >
          Искать в Genius
        </button>
        <button type="button" class="lyrics-chip" @click="choose('auto', true)">
          Автоматически
        </button>
      </div>
    </div>

        <q-scroll-area v-else ref="scroller" class="lyrics-scroll" :class="{ 'lyrics-awaiting-vocal': countdown > 0 }" @wheel="onStageWheel">
          <div
            :key="player.current?.id"
            class="lyrics-lines"
            :class="[
              `align-${s.align}`,
              { 'hl-karaoke': karaoke },
              `ann-${markMode}`,
              { motion: phraseMotion && synced, plain: !synced },
            ]"
          >
            <template v-if="synced">
              <button
                v-for="(line, i) in lines"
                :key="i"
                :ref="(el) => setLineRef(el, i)"
                v-memo="[ui.settings.economyMode ? line.text : words[i], activeIndex < 0, Math.max(-2, Math.min(2, i - activeIndex)), lineAnnotations[i], searchMatches, searchMatchIndex]"
                class="lyric-line"
                :aria-current="i === activeIndex ? 'true' : undefined"
                :title="formatDuration(line.time_ms)"
                :class="[lineClass(i), { annotated: !!lineAnnotations[i], matched: matchedLines.has(i), found: searchMatches[searchMatchIndex] === i }]"
                @click="seekTo(line.time_ms)"
                @contextmenu.stop.prevent="onLineMenu($event, i)"
              >
                <span v-if="ui.settings.economyMode" class="lyric-text">{{ plainLyricLine(line.text) }}</span>
                <span v-else class="lyric-text"><span v-for="(word, wordIndex) in words[i]" :key="wordIndex" :ref="el => setWordRef(el, i, wordIndex)" :data-word-id="fxWordId(i, wordIndex)" class="lyric-word">{{ word.text }}</span></span>
                <span
                  v-if="lineAnnotations[i]"
                  class="lyric-note"
                  title="Разбор строки"
                  @click.stop="openAnnotation(lineAnnotations[i])"
                >
                  <Icon name="info" :size="13" />
                </span>
              </button>
            </template>
            <div v-else class="lyrics-plain-text">
              <p
                v-for="(line, i) in lines"
                :key="i"
                :ref="(el) => setLineRef(el, i)"
                :class="{
                  matched: matchedLines.has(i), found: searchMatches[searchMatchIndex] === i,
                  'lyric-part': isPart(line.text),
                  annotated: !isPart(line.text) && !!lineAnnotations[i],
                }"
                @click="
                  !isPart(line.text) &&
                  lineAnnotations[i] &&
                  openAnnotation(lineAnnotations[i])
                "
                @contextmenu.stop.prevent="onLineMenu($event, i)"
              >
                <span class="lyric-text">{{ partLabel(line.text) }}</span>
                <span
                  v-if="!isPart(line.text) && lineAnnotations[i]"
                  class="lyric-note"
                  title="Разбор строки"
                  @click.stop="openAnnotation(lineAnnotations[i])"
                >
                  <Icon name="info" :size="12" />
                </span>
              </p>
            </div>
          </div>
        </q-scroll-area>
        <Transition name="follow">
          <button v-if="manualScrolling && synced && !searchText && activeIndex >= 0" class="lyrics-follow" type="button" @click="resumeFollow">
            <Icon name="wave" :size="16" /> К текущей строке
          </button>
        </Transition>
        <LyricsEffectsLayer v-if="fxAllowed && fx.events.length" ref="effectsLayer" :timeline="fxTimeline" :enabled="fxAllowed" :track-key="fxTrackKey" />
        <div v-if="countdown" class="lyrics-countdown" aria-label="До начала вокала">
          <Transition name="countdown-number" mode="out-in"><span :key="countdown">{{ countdown }}</span></Transition>
        </div>
        </div>
        <LyricsQueue v-if="showQueue" @close="showQueue = false" />
      </div>

      <div v-if="footVisible && !clipReady" class="lyrics-foot">
        <span v-if="originTag && ui.settings.lyricsShowOrigin"
          >Источник: <b>{{ originTag }}</b></span
        >

        <template v-if="creditsVisible">
          <span v-if="credits.length" class="lyrics-people">
            <button
              v-for="person in credits"
              :key="`${person.id}-${person.role}-${person.name}`"
              type="button"
              class="lyrics-person"
              @click="openPerson(person)"
            >
              <img v-if="person.image" :src="person.image" alt="" />
              <span v-else class="lyrics-person-dot">{{
                person.name.slice(0, 1)
              }}</span>
              <span>{{ person.name }}</span>
              <i>{{ person.role }}</i>
            </button>
          </span>
          <span v-else-if="writers"
            >Авторы: <b>{{ writers }}</b></span
          >
        </template>
      </div>

    <button
      v-if="hint"
      ref="hintEl"
      type="button"
      class="lyric-hint"
      :style="{ left: `${hint.x}px`, top: `${hint.y}px` }"
      @click.stop="openHint"
    >
      <Icon name="info" :size="14" />
      <span>Разбор строки</span>
    </button>

    <q-dialog v-model="annotationOpen">
      <div class="ann-card">
        <div class="ann-head">
          <div class="ann-title ellipsis">{{ player.current?.title }}</div>
          <div class="icon-btn round" @click="annotationOpen = false">
            <Icon name="close" :size="16" />
          </div>
        </div>
        <div v-if="activeAnnotation" class="ann-frag">
          {{ activeAnnotation.fragment }}
        </div>
        <p v-if="activeAnnotation" class="ann-text">
          {{ activeAnnotation.text }}
        </p>
        <div class="ann-foot">
          <span class="ann-by ellipsis">
            {{
              activeAnnotation?.authors?.length
                ? activeAnnotation.authors.map((a) => a.name).join(", ")
                : "Genius"
            }}
          </span>
          <a
            v-if="activeAnnotation?.url"
            class="ann-link"
            @click.prevent="openUrl(activeAnnotation.url)"
            >Источник</a
          >
        </div>
      </div>
    </q-dialog>

    <TrackMenu
      v-if="player.current"
      :track="player.current"
      :context-menu="true"
    />
  </div>
</template>

<script setup lang="ts">
import PlaybackSlider from "@/components/player/PlaybackSlider.vue";
import DurationToggle from "@/components/player/DurationToggle.vue";
import { activeLyricIndex, plainLyricLine, readLyricsOffset, timingLimitMs } from "@/lib/lyricsTiming";
import ListeningTabs from '@/components/player/ListeningTabs.vue';
import ListeningTransport from '@/components/player/ListeningTransport.vue';
import { useCoverPalette } from '@/composables/useCoverPalette';
import ExtraLyricsSources from "@/components/lyrics/ExtraLyricsSources.vue";
import { computed, nextTick, onBeforeUnmount, ref, shallowReactive, watch, watchPostEffect } from "vue";
import type { QScrollArea } from "quasar";
import { Notify } from 'quasar';
import { useRoute, useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import ClipBackgroundControl from '@/components/clips/ClipBackgroundControl.vue';
import { defineAsyncComponent } from 'vue';
const MusicClipBackdrop = defineAsyncComponent(() => import('@/components/clips/MusicClipBackdrop.vue'));
import FeedbackHeart from '@/components/creative/FeedbackHeart.vue';
import LyricsBackdrop from "@/components/lyrics/LyricsBackdrop.vue";
import LyricsQueue from "@/components/lyrics/LyricsQueue.vue";
import LyricsEffectsLayer from "@/components/lyrics/LyricsEffectsLayer.vue";
import type { FxFrame } from "@/lib/lyricsFx/rendererTypes";
import { fingerprint } from "@/lib/lyricsFx/planner";
import { useLyricsFxStore } from "@/stores/lyricsFx";
import WindowControls from "@/components/WindowControls.vue";
import { startWindowDrag } from "@/lib/window";
import { useWindowState } from "@/composables/useWindowState";
import LyricsSettingsPanel from "@/components/lyrics/LyricsSettingsPanel.vue";
import TrackMenu from "@/components/TrackMenu.vue";
import { api } from "@/api/client";
import type { GeniusQuote } from "@/api/types";
import { audio, playbackEvents } from "@/lib/audio";
import { lineWords, vocalCountdown, wordFill, wordLift } from "@/lib/karaoke";
import { createScrollFollower } from "@/lib/smoothScroll";
import { artistNames, formatDuration } from "@/lib/format";
import { vSeekPreview } from "@/components/player/seekPreview";
import { largeCoverUrl, thumbnailUrl } from '@/lib/coverArtwork';
import { ORIGIN_LABEL } from "@/lib/lyricsSource";
import { useGeniusStore } from "@/stores/genius";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";
import { useUiStore } from "@/stores/ui/index";

type Credit = { id: number; name: string; role: string; image: string };

type SourcePick = "auto" | "lrclib" | "netease" | "kugou" | "qqmusic" | "genius";

const player = usePlayerStore();
const emit = defineEmits<{ 'clip-ready': [value: boolean] }>();
const clipReady = ref(false), clipBrowsing = ref(false), coverFailed = ref(false);
const clipAligning = ref(false);
function clipBackgroundReady(value: boolean) { clipReady.value = value; emit('clip-ready', value); }
watch(clipReady, async () => { await nextTick(); if (synced.value && !searchText.value.trim()) scrollToLine(activeIndex.value); });
watch(() => [player.current?.id, player.current?.cover_url], () => { coverFailed.value = false; clipBackgroundReady(false); clipBrowsing.value = false; });
function clipError(message: string) { Notify.create({ message, group: `clip-background-${player.current?.id}`, timeout: 5000 }); }
const {
  expanded: windowExpanded,
  fullscreen: nativeFullscreen,
  ready: windowReady,
  toggleFullscreen: toggleWindow,
  exitFullscreen,
} = useWindowState();
const openedFromPlayer = player.lyricsFullscreen;
watch([windowExpanded, windowReady], ([expanded, ready]) => {
  if (ready) player.lyricsFullscreen = openedFromPlayer || expanded;
}, { immediate: true });
const router = useRouter();
const route = useRoute();
const ui = useUiStore();
watch(() => [ui.videoBackgroundEnabled, player.showLyrics], () => {
  clipBackgroundReady(false);
  clipAligning.value = false;
});
const genius = useGeniusStore();
const library = useLibraryStore();
const fx = useLyricsFxStore();

const s = computed(() => ({
  fontSize: ui.settings.lyricsFontSize,
  lineHeight: ui.settings.lyricsLineHeight,
  weight: ui.settings.lyricsWeight,
  backgroundBlur: ui.settings.lyricsBackgroundBlur,
  backgroundOpacity: ui.settings.lyricsBackgroundOpacity,
  lineBlur: ui.settings.economyMode ? 0 : ui.settings.lyricsLineBlur,
  inactive: ui.settings.lyricsInactive,
  align: ui.settings.lyricsAlign,
  backdrop: ui.settings.lyricsBackdrop,
  glow: !ui.settings.economyMode && ui.settings.lyricsGlow,
  showArtwork: ui.settings.lyricsShowArtwork,
  motion: ui.settings.lyricsMotion,
  annotations: ui.settings.lyricsAnnotations,
  annotationMark: ui.settings.lyricsAnnotationMark,
}));

const markMode = computed(() =>
  s.value.annotations ? s.value.annotationMark : "off",
);

const showSettings = ref(false);
const showQueue = ref(false);
const searchText = ref('');
const searchMatchIndex = ref(0);
const searchMatches = computed(() => {
  const query = searchText.value.trim().toLocaleLowerCase();
  return query ? lines.value.flatMap((line, index) => line.text.toLocaleLowerCase().includes(query) ? [index] : []) : [];
});
const matchedLines = computed(() => new Set(searchMatches.value));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const prefersReducedMotion = ref(reducedMotion.matches);
const updateMotion = () => { prefersReducedMotion.value = reducedMotion.matches; };
reducedMotion.addEventListener('change', updateMotion);
onBeforeUnmount(() => reducedMotion.removeEventListener('change', updateMotion));
const motionAllowed = computed(() => s.value.motion && ui.motionEnabled && !prefersReducedMotion.value);
const scrubbing = ref<number | null>(null);
const seekValue = computed(() => scrubbing.value ?? player.progress);
function commitSeek(value: number | null) { player.seek(Number(value ?? 0)); scrubbing.value = null; }
function scrollToLine(index: number) {
  const el = lineRefs.value[index];
  const area = scroller.value;
  if (!el || !area) return;
  const scrollTarget = area.getScrollTarget() as HTMLElement;
  const target = Math.max(0, Math.min(scrollTarget.scrollHeight - scrollTarget.clientHeight, el.offsetTop - area.$el.clientHeight * 0.36));
  const nearby = Math.abs(target - scrollTarget.scrollTop) <= scrollTarget.clientHeight * 1.25;
  scrollFollower.move(target, nearby && motionAllowed.value && !audio.paused && !audio.seeking);
}
function findNext() {
  if (!searchMatches.value.length) return;
  searchMatchIndex.value = (searchMatchIndex.value + 1) % searchMatches.value.length;
  scrollToLine(searchMatches.value[searchMatchIndex.value]!);
}
const scroller = ref<QScrollArea | null>(null);
const lineRefs = ref<Array<HTMLElement | null>>([]);
const scrollFollower = createScrollFollower(
  () => (scroller.value?.getScrollTarget() as HTMLElement | undefined)?.scrollTop ?? 0,
  value => scroller.value?.setScrollPosition('vertical', value, 0),
);
let manualScrollTimer: ReturnType<typeof setTimeout> | undefined;
const manualScrolling = ref(false);
onBeforeUnmount(() => { scrollFollower.stop(); clearTimeout(manualScrollTimer); });
watch(scroller, area => { if (!area) scrollFollower.stop(); });
watch(motionAllowed, enabled => {
  if (!enabled && !manualScrolling.value && !searchText.value.trim()) scrollToLine(activeIndex.value);
});

const ARTWORK_MIN_WIDTH = 720;
const root = ref<HTMLElement | null>(null);
const panelWidth = ref(1400);
let sizeObserver: ResizeObserver | null = null;

watch(root, (el) => {
  sizeObserver?.disconnect();
  sizeObserver = null;
  if (!el || typeof ResizeObserver === "undefined") return;
  panelWidth.value = el.clientWidth || panelWidth.value;
  sizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width;
    if (width) panelWidth.value = width;
  });
  sizeObserver.observe(el);
});

onBeforeUnmount(() => {
  sizeObserver?.disconnect();
  sizeObserver = null;
});

const lines = computed(() => player.lyrics?.lines || []);
watch(searchMatches, async () => {
  searchMatchIndex.value = 0;
  await nextTick();
  const match = searchMatches.value[0];
  if (match !== undefined) scrollToLine(match);
  else if (!searchText.value.trim()) scrollToLine(activeIndex.value);
});
const synced = computed(() => Boolean(player.lyrics?.synced));
const coverUrl = computed(() => {
  const original = player.current?.cover_url || '';
  if (coverFailed.value) return original;
  return ui.settings.economyMode ? thumbnailUrl(original, 400) : largeCoverUrl(original);
});
const { style: paletteStyle } = useCoverPalette(() => player.current?.cover_url);
const artistLink = computed(() => {
  const id = player.current?.artists[0]?.id;
  return id && !id.startsWith('local');
});
const artistLabel = computed(() =>
  player.current ? artistNames(player.current.artists) : "",
);
const writers = computed(() => player.lyrics?.writers?.join(", ") || "");

const artworkVisible = computed(
  () =>
    s.value.showArtwork &&
    (!showQueue.value || panelWidth.value >= 1180) &&
    Boolean(coverUrl.value) &&
    panelWidth.value >= ARTWORK_MIN_WIDTH,
);

const isLiked = computed(() =>
  player.current ? library.liked(player.current.id) : false,
);

function toggleLike() {
  if (player.current) void library.toggleLike(player.current);
}

const credits = computed<Credit[]>(() => {
  const current = player.current;
  if (!current || genius.songKey !== String(current.id)) return [];
  return (genius.people as Credit[])
    .filter((person) => person.id > 0)
    .slice(0, 8);
});

function openPerson(person: Credit) {
  void router.push({
    name: "genius-artist",
    params: { id: String(person.id) },
    query: { role: person.role },
  });
}

const annotations = computed<GeniusQuote[]>(() => {
  const current = player.current;
  if (!current || genius.songKey !== String(current.id)) return [];
  return genius.song?.quotes || [];
});

function normText(value: string): string {
  return (value || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function annotationFor(text: string): GeniusQuote | null {
  const line = normText(text);
  if (line.length < 6) return null;

  for (const quote of annotations.value) {
    const frag = normText(quote.fragment);
    if (!frag) continue;
    if (frag.includes(line) || line.includes(frag)) return quote;


    const parts = (quote.fragment || "")
      .split(/\r?\n/)
      .map(normText)
      .filter((part) => part.length >= 6);
    if (parts.some((part) => part === line || part.includes(line))) {
      return quote;
    }
  }
  return null;
}

const lineAnnotations = computed<Array<GeniusQuote | null>>(() => {
  if (!s.value.annotations) return lines.value.map(() => null);
  return lines.value.map((line) => annotationFor(line.text));
});

const activeAnnotation = ref<GeniusQuote | null>(null);
const annotationOpen = computed({
  get: () => !!activeAnnotation.value,
  set: (value: boolean) => {
    if (!value) activeAnnotation.value = null;
  },
});

function openAnnotation(quote: GeniusQuote | null) {
  if (quote) activeAnnotation.value = quote;
  hint.value = null;
}

const hintEl = ref<HTMLElement | null>(null);
const hint = ref<{ x: number; y: number; quote: GeniusQuote } | null>(null);

function onLineMenu(event: MouseEvent, index: number) {
  const quote = lineAnnotations.value[index];
  if (!quote) {
    hint.value = null;
    return;
  }
  hint.value = {
    x: Math.min(event.clientX, window.innerWidth - 190),
    y: Math.min(event.clientY, window.innerHeight - 60),
    quote,
  };
}

function openHint() {
  openAnnotation(hint.value?.quote ?? null);
}

function closeHint(event?: Event) {
  if (!hint.value) return;
  const el = hintEl.value;
  if (event && el && event.composedPath().includes(el)) return;
  hint.value = null;
}

function dismissSettings(event: PointerEvent) {
  if (!showSettings.value || !(event.target instanceof Element)) return;
  if (!event.target.closest('#lyrics-view-settings, [aria-controls="lyrics-view-settings"], .q-menu, .q-dialog')) showSettings.value = false;
}

function onHintKey(event: KeyboardEvent) {
  if (event.key === 'F11' && !event.defaultPrevented && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    void toggleWindow();
    return;
  }
  if (event.key !== "Escape" || event.repeat || event.defaultPrevented) return;
  if (annotationOpen.value || document.querySelector('.q-dialog, .q-menu')) return;
  event.preventDefault();
  if (hint.value) hint.value = null;
  else if (showSettings.value) showSettings.value = false;
  else if (showQueue.value) showQueue.value = false;
  else if (searchText.value) searchText.value = '';
  else if (nativeFullscreen.value) void exitFullscreen();
  else player.closeLyrics();
}

window.addEventListener("pointerdown", closeHint);
window.addEventListener("pointerdown", dismissSettings);
window.addEventListener("wheel", closeHint, { passive: true });
window.addEventListener("keydown", onHintKey);

onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", closeHint);
  window.removeEventListener("pointerdown", dismissSettings);
  window.removeEventListener("wheel", closeHint);
  window.removeEventListener("keydown", onHintKey);
});

watch(
  () => player.current?.id,
  () => {
    hint.value = null;
    activeAnnotation.value = null;
  },
);

function openUrl(url: string) {
  if (url) void api.openExternal(url);
}

watch(
  () => [player.showLyrics, player.current?.id] as const,
  ([shown, id]) => {
    if (shown && id && !id.startsWith('local:') && genius.ready) void genius.fetchSong(player.current);
  },
  { immediate: true },
);

function isPart(text: string): boolean {
  const value = (text || "").trim();
  return value.length > 2 && value.startsWith("[") && value.endsWith("]");
}

function partLabel(text: string): string {
  const value = (text || "").trim();
  return isPart(value) ? value.slice(1, -1).trim() : text;
}

const sources: Array<{ id: SourcePick; label: string }> = [
  { id: "auto", label: "Авто" },
  { id: "lrclib", label: "LRCLIB" },
  { id: "genius", label: "Genius" },
];

const pick = computed<SourcePick>(
  () => (player.lyricsPick as SourcePick | null) ?? "auto",
);

const searchingIn = computed(() => {
  if (pick.value === "lrclib") return "LRCLIB";
  if (pick.value === "kugou") return "KuGou";
  if (pick.value === "qqmusic") return "QQ Music";
  if (pick.value === "netease") return "NetEase";
  if (pick.value === "genius") return "Genius";
  return "LRCLIB, Яндексе, NetEase, KuGou, QQ Music и Genius";
});

const originTag = computed(() => {
  const origin = player.lyricsOrigin;
  if (!origin || !lines.value.length) return "";
  return ORIGIN_LABEL[origin];
});

const creditsVisible = computed(
  () =>
    ui.settings.lyricsShowCredits &&
    (credits.value.length > 0 || Boolean(writers.value)),
);

const footVisible = computed(
  () =>
    creditsVisible.value ||
    (ui.settings.lyricsShowOrigin && Boolean(originTag.value)),
);

async function choose(id: SourcePick, force = false) {
  await player.setLyricsSource(id === "auto" ? null : id, force);
}

const visualStyle = computed(() => ({
  ...paletteStyle.value,
  "--clip-lyrics-size": `${ui.settings.clipLyricsSize}px`,
  "--lyrics-size": `${s.value.fontSize}px`,
  "--lyrics-line-height": `${s.value.lineHeight}`,
  "--lyrics-weight": `${s.value.weight}`,
  "--lyrics-inactive": `${s.value.inactive / 100}`,
  "--lyrics-bg-blur": `${s.value.backgroundBlur}px`,
  "--lyrics-bg-opacity": `${s.value.backgroundOpacity / 100}`,
  "--lyrics-line-blur": `${s.value.lineBlur}px`,
}));

const timingKey = computed(() => player.current ? `aureon.lyricsTiming.${player.current.id}` : null);
const timingOffset = ref(0);
watch(timingKey, () => {
  timingOffset.value = player.current ? readLyricsOffset(player.current.id) : 0;
}, { immediate: true, flush: "sync" });

function saveTimingOffset(value: number) {
  const key = timingKey.value;
  if (!key || !Number.isFinite(value)) return;
  const offset = Math.max(-timingLimitMs, Math.min(timingLimitMs, Math.round(value)));
  try {
    if (offset === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, String(offset));
    timingOffset.value = offset;
  } catch {
    Notify.create({ message: "Не удалось сохранить сдвиг текста" });
  }
}

const playbackMs = ref(player.progress * 1000);
const clockMs = computed(() => playbackMs.value - timingOffset.value);
const activeIndex = computed(() => {
  if (!synced.value) return -1;
  return activeLyricIndex(lines.value, clockMs.value);
});
const words = computed(() => ui.settings.economyMode ? [] : lines.value.map((line, i) => lineWords(line, lines.value[i + 1]?.time_ms ?? (player.duration > 0 ? player.duration * 1000 : undefined))));
const firstVocal = computed(() => words.value.find(row => row.some(word => word.text.trim()))?.[0]?.start);
const countdown = computed(() => synced.value ? vocalCountdown(firstVocal.value, clockMs.value) : 0);
const karaoke = computed(
  () => !ui.settings.economyMode && synced.value && player.showLyrics && ui.settings.lyricsHighlight === "karaoke",
);
const effectsLayer = ref<InstanceType<typeof LyricsEffectsLayer> | null>(null);
const wordRefs = shallowReactive(new Map<string, HTMLElement>());
function fxWordId(line: number, word: number) { return `l${line}-w${word}`; }
function setWordRef(element: unknown, line: number, word: number) {
  const id=fxWordId(line,word);
  if (element instanceof HTMLElement) wordRefs.set(id,element); else wordRefs.delete(id);
}
const phraseMotion = computed(() => motionAllowed.value && !manualScrolling.value && !searchText.value && !player.pendingResume);
const activeWords = computed(() => {
  const line = karaoke.value ? activeIndex.value : -1;
  if (line < 0) return [];
  return (words.value[line] ?? []).map((word, index) => ({
    word, el: wordRefs.get(fxWordId(line, index)), fill: -1, lift: 0,
  }));
});

let previousWords: typeof activeWords.value = [];
watchPostEffect(() => {
  const row = activeWords.value;
  if (previousWords !== row) {
    for (const { el } of previousWords) {
      if (!el) continue;
      el.classList.remove("word-singing", "word-sung");
      el.style.removeProperty("--word-fill");
      el.style.removeProperty("transform");
    }
    previousWords = row;
  }
  if (!row.length) return;
  const now = clockMs.value;
  const animate = phraseMotion.value;
  for (const item of row) {
    const { word, el } = item;
    if (!el) continue;
    const fill = wordFill(word, now);
    if (item.fill !== fill) {
      const singing = fill > 0 && fill < 100;
      if (item.fill <= 0 || item.fill >= 100 || !singing) {
        el.classList.toggle("word-singing", singing);
        el.classList.toggle("word-sung", fill === 100);
      }
      if (singing) el.style.setProperty("--word-fill", fill.toFixed(2) + "%");
      else el.style.removeProperty("--word-fill");
      item.fill = fill;
    }
    const lift = animate ? wordLift(word, now) : 0;
    if (lift !== item.lift) {
      el.style.transform = lift
        ? `translate3d(0, ${(-.088 * lift).toFixed(4)}em, 0) scale(${(1 + .018 * lift).toFixed(4)})`
        : "";
      item.lift = lift;
    }
  }
});

const fxAllowed=computed(()=>fx.enabled && motionAllowed.value && synced.value && player.showLyrics && !player.pendingResume);
const fxTrackKey=computed(()=>`${fx.sourceKey}|${fingerprint(JSON.stringify(fx.document.words))}`);
const fxWords=computed(()=>new Map(fx.document.words.map(word=>[word.id,word])));
const effectFrames=computed<FxFrame[]>(()=>fxAllowed.value?fx.events.flatMap(event=>{
  if (clockMs.value<event.startMs || clockMs.value>=event.startMs+event.durationMs) return [];
  const word=fxWords.value.get(event.wordId),element=wordRefs.get(event.wordId);
  return word && element ? [{event,word,element,fill:Math.max(0,Math.min(1,(clockMs.value-word.startMs)/Math.max(1,word.endMs-word.startMs)))}] : [];
}):[]);
const fxTimeline = {
  get nowMs() { return clockMs.value; },
  get frames() { return effectFrames.value; },
};
watch(lines,()=>{ wordRefs.clear(); effectsLayer.value?.clear(); },{flush:'pre'});

function syncEffectClock() {
  playbackMs.value = (player.pendingResume ? player.progress : audio.currentTime) * 1000;
  if (audio.paused || audio.seeking) scrollFollower.stop();
  void nextTick(()=>effectsLayer.value?.render());
}
playbackEvents.addEventListener('pause',syncEffectClock);playbackEvents.addEventListener('seeked',syncEffectClock);
onBeforeUnmount(()=>{playbackEvents.removeEventListener('pause',syncEffectClock);playbackEvents.removeEventListener('seeked',syncEffectClock)});

watch(() => player.progress, seconds => {
  if (!player.isPlaying || ui.settings.economyMode) playbackMs.value = seconds * 1000;
});

const pageVisible = ref(!document.hidden);
function updateVisibility() {
  pageVisible.value = !document.hidden;
  if (document.hidden) scrollFollower.stop();
  else syncEffectClock();
}
document.addEventListener('visibilitychange', updateVisibility);
onBeforeUnmount(() => document.removeEventListener('visibilitychange', updateVisibility));
let raf = 0;

function tick() {
  playbackMs.value = (player.pendingResume ? player.progress : audio.currentTime) * 1000;
  raf = requestAnimationFrame(tick);
}

function stopTick() {
  if (!raf) return;
  cancelAnimationFrame(raf);
  raf = 0;
}

watch(
  () => !ui.settings.economyMode && pageVisible.value && synced.value && player.showLyrics && player.isPlaying,
  (on) => {
    if (on && !raf) raf = requestAnimationFrame(tick);
    if (!on) stopTick();
  },
  { immediate: true },
);

onBeforeUnmount(stopTick);

function openAlbum() {
  const id = player.current?.album_id;
  if (id) void router.push(`/album/${id}`);
}

function openArtist() {
  const id = player.current?.artists[0]?.id;
  if (id && !id.startsWith('local')) void router.push(`/artist/${id}`);
}

function setLineRef(el: unknown, i: number) {
  lineRefs.value[i] = (el as HTMLElement | null) ?? null;
}

function seekTo(ms: number) {
  if (!synced.value || ms < 0) return;
  clearTimeout(manualScrollTimer);
  manualScrolling.value = false;
  clipBrowsing.value = false;
  player.seek(Math.max(0, (ms + timingOffset.value) / 1000));
}

function lineClass(i: number) {
  const active = activeIndex.value;
  return {
    on: i === active,
    past: synced.value && i < active,
    near: synced.value && Math.abs(i - active) === 1,
    far: synced.value && active >= 0 && Math.abs(i - active) > 1,
  };
}

function resumeFollow() {
  clearTimeout(manualScrollTimer);
  manualScrolling.value = false;
  clipBrowsing.value = false;
  if (!searchText.value.trim()) scrollToLine(activeIndex.value);
}

function onStageWheel(event: WheelEvent) {
  scrollFollower.stop();
  manualScrolling.value = true;
  clipBrowsing.value = clipReady.value;
  clearTimeout(manualScrollTimer);
  manualScrollTimer = setTimeout(resumeFollow, 3000);
  const area = scroller.value;
  if (!area) return;
  const target = area.getScrollTarget() as HTMLElement | null;
  if (!target) return;
  const max = target.scrollHeight - target.clientHeight;
  if (max <= 0) return;
  event.preventDefault();
  event.stopPropagation();
  let step = event.deltaY;
  if (event.deltaMode === 1) step *= 18;
  else if (event.deltaMode === 2) step *= target.clientHeight;
  target.scrollTop = Math.min(max, Math.max(0, target.scrollTop + step));
}

watch(
  () => activeIndex.value,
  (i) => {
    if (!synced.value || i < 0) return;
    if (!searchText.value.trim() && !manualScrolling.value) scrollToLine(i);
  },
  { flush: 'post' },
);
watch([lines, showQueue, artworkVisible, panelWidth, () => s.value.fontSize, () => s.value.lineHeight, () => player.showLyrics, () => player.lyricsFullscreen,
  () => ui.settings.clipLyricsSize, () => ui.settings.clipLyricsFont, () => ui.settings.clipLyricsPosition], async () => {
  await nextTick();
  if (!searchText.value.trim()) scrollToLine(activeIndex.value);
}, { immediate: true });

watch(
  () => route.fullPath,
  () => {
    if (player.lyricsFullscreen) player.closeLyrics();
  },
);
</script>

<style scoped>
.lyrics-clip-backdrop { z-index:-2; }
.clip-alignment-status { display:inline-flex;align-items:center;gap:6px;max-width:170px;color:#ffffffb3;font-size:11px; }
.lyrics-wrap { --clip-control-fg:#ffffffb3;--clip-control-hover:#fff;--clip-control-hover-bg:#ffffff18;--clip-control-on:#fff; }
</style>
