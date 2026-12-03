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
    :data-perspective="ui.settings.lyricsPerspective || undefined"
  >
    <LyricsBackdrop :cover="coverUrl" :mode="s.backdrop" :blur="s.backgroundBlur" :opacity="s.backgroundOpacity" :motion="motionAllowed" />
    <MusicClipBackdrop class="lyrics-clip-backdrop" :track="player.current" :enabled="ui.settings.musicVideoBackground" :blur-px="ui.settings.musicVideoBlur" :active="player.showLyrics && !player.fullscreen && !player.loading" :position="player.progress" :playing="player.isPlaying" :playback-rate="player.playbackRate" :pending-resume="player.pendingResume" :alignment-allowed="!player.censorReplaced && !player.playingLocal" @ready="clipBackgroundReady" @loading="clipAligning = $event" @error="clipError" />

    <header class="lyrics-navigation" :class="{ 'tools-below': !ui.settings.lyricsToolsInline }" @mousedown.self="startWindowDrag">
      <nav class="lyrics-tabs" aria-label="Разделы плеера">
        <button type="button" @click="player.closeLyrics()">Главная</button>
        <button type="button" class="active" aria-current="page">Текст</button>
        <button type="button" :class="{ active: showQueue }" :aria-pressed="showQueue" @click="showQueue = !showQueue">Очередь</button>
      </nav>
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
          <ClipBackgroundControl v-if="player.current" :track="player.current" :active="player.showLyrics && !player.fullscreen" />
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
          v-else-if="tool === 'artwork'" type="button" aria-label="Большая обложка"
          class="icon-btn round"
          data-no-drag
          @click="player.openFullscreen()"
        >
          <Icon name="album" :size="17" />
          <q-tooltip>Большая обложка</q-tooltip>
        </button>
        <button v-else-if="tool === 'close'" type="button" class="icon-btn round" data-no-drag aria-label="Закрыть текст" @click="player.toggleLyrics()">
          <Icon name="close" :size="18" />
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
            <div class="lyrics-artwork-side">
              <button
                type="button"
                class="la-btn"
                :class="{ on: isLiked }"
                @click.stop="toggleLike"
              >
                <FeedbackHeart :active="isLiked" :size="17" />
                <q-tooltip>
                  {{ isLiked ? "Убрать из любимых" : "Мне нравится" }}
                </q-tooltip>
              </button>
              <button
                type="button"
                class="la-btn"
                @click.stop="player.openFullscreen()"
              >
                <Icon name="album" :size="17" />
                <q-tooltip>Большая обложка</q-tooltip>
              </button>
            </div>


          </div>
          <Transition name="lyrics-meta-swap" mode="out-in"><div :key="player.current?.id" class="lyrics-artwork-meta">
            <div class="lyrics-artwork-title" :title="player.current?.title">{{ player.current?.title }}</div>
            <div class="lyrics-subtitle ellipsis">{{ artistLabel }}</div>
          </div>
          </Transition>
          <div class="lyrics-seek">
            <q-slider :model-value="seekValue" :min="0" :max="Math.max(player.duration, 1)" :step="1" color="white" aria-label="Позиция воспроизведения" @update:model-value="scrubbing = Number($event ?? 0)" @change="commitSeek" />
            <div><span>{{ formatDuration(seekValue * 1000) }}</span><span>{{ formatDuration(player.duration * 1000) }}</span></div>
          </div>
            <div class="lyrics-artwork-controls">
              <button
                type="button"
                class="la-btn"
                :class="{ on: player.shuffle }"
                @click.stop="player.toggleShuffle()"
              >
                <Icon name="shuffle" :size="16" />
                <q-tooltip>Перемешать</q-tooltip>
              </button>
              <button
                type="button"
                class="la-btn"
                :disabled="!player.hasPrev"
                @click.stop="player.prev()"
              >
                <Icon name="prev" :size="18" />
              </button>
              <button
                type="button"
                class="la-btn la-btn-main"
                @click.stop="player.toggle()"
              >
                <Icon :name="player.isPlaying ? 'pause' : 'play'" :size="22" />
              </button>
              <button
                type="button"
                class="la-btn"
                :disabled="!player.hasNext"
                @click.stop="player.next()"
              >
                <Icon name="next" :size="18" />
              </button>
              <button
                type="button"
                class="la-btn"
                :class="{ on: player.repeat !== 'off' }"
                @click.stop="player.cycleRepeat()"
              >
                <Icon
                  :name="player.repeat === 'one' ? 'repeatOne' : 'repeat'"
                  :size="16"
                />
                <q-tooltip>Повтор</q-tooltip>
              </button>
            </div>
          <button v-if="player.current?.artists[0]?.id && !player.current.artists[0].id.startsWith('local')" type="button" class="lyrics-artist-link" @click="openArtist"><Icon name="artist" :size="16" /> Об исполнителе</button>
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
              { motion: motionAllowed && synced, plain: !synced },
            ]"
          >
            <template v-if="synced">
              <button
                v-for="(line, i) in lines"
                :key="i"
                :ref="(el) => setLineRef(el, i)"
                class="lyric-line"
                :class="[lineClass(i), { annotated: !!lineAnnotations[i], matched: searchMatches.includes(i), found: searchMatches[searchMatchIndex] === i }]"
                @click="seekTo(line.time_ms)"
                @contextmenu.stop.prevent="onLineMenu($event, i)"
              >
                <span class="lyric-text"><span v-for="(word, wordIndex) in words[i]" :key="wordIndex" :ref="el => setWordRef(el, i, wordIndex)" :data-word-id="fxWordId(i, wordIndex)" class="lyric-word" :class="{ 'word-singing': karaoke && clockMs >= word.start && clockMs < word.end }" :style="{ '--word-fill': karaoke ? `${wordFill(word, clockMs)}%` : undefined, '--word-delay': `${Math.min(wordIndex * 22, 260)}ms` }">{{ word.text }}</span></span>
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
                  matched: searchMatches.includes(i), found: searchMatches[searchMatchIndex] === i,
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
        <LyricsEffectsLayer ref="effectsLayer" :now-ms="clockMs" :frames="effectFrames" :enabled="fxAllowed" :perspective="ui.settings.lyricsPerspective" :track-key="fxTrackKey" />
        <div v-if="countdown" class="lyrics-countdown" aria-label="До начала вокала">
          <Transition name="countdown-number" mode="out-in"><span :key="countdown">{{ countdown }}</span></Transition>
        </div>
        </div>
        <LyricsQueue v-show="showQueue" @close="showQueue = false" />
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
import { activeLyricIndex, readLyricsOffset, timingLimitMs } from "@/lib/lyricsTiming";
import ExtraLyricsSources from "@/components/lyrics/ExtraLyricsSources.vue";
import { computed, nextTick, onBeforeUnmount, ref, shallowReactive, watch } from "vue";
import type { QScrollArea } from "quasar";
import { Notify } from 'quasar';
import { useRoute, useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import ClipBackgroundControl from '@/components/clips/ClipBackgroundControl.vue';
import MusicClipBackdrop from '@/components/clips/MusicClipBackdrop.vue';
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
import { audio } from "@/lib/audio";
import { lineWords, vocalCountdown, wordFill } from "@/lib/karaoke";
import { createScrollFollower } from "@/lib/smoothScroll";
import { artistNames, formatDuration } from "@/lib/format";
import { largeCoverUrl } from '@/lib/coverArtwork';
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
watch([windowExpanded, windowReady], ([expanded, ready]) => {
  if (ready) player.lyricsFullscreen = expanded;
}, { immediate: true });
const router = useRouter();
const route = useRoute();
const ui = useUiStore();
watch(() => [ui.settings.musicVideoBackground, player.showLyrics], () => clipBackgroundReady(false));
const genius = useGeniusStore();
const library = useLibraryStore();
const fx = useLyricsFxStore();

const s = computed(() => ({
  fontSize: ui.settings.lyricsFontSize,
  lineHeight: ui.settings.lyricsLineHeight,
  weight: ui.settings.lyricsWeight,
  backgroundBlur: ui.settings.lyricsBackgroundBlur,
  backgroundOpacity: ui.settings.lyricsBackgroundOpacity,
  lineBlur: ui.settings.lyricsLineBlur,
  inactive: ui.settings.lyricsInactive,
  align: ui.settings.lyricsAlign,
  backdrop: ui.settings.lyricsBackdrop,
  glow: ui.settings.lyricsGlow,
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
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const prefersReducedMotion = ref(reducedMotion.matches);
const updateMotion = () => { prefersReducedMotion.value = reducedMotion.matches; };
reducedMotion.addEventListener('change', updateMotion);
onBeforeUnmount(() => reducedMotion.removeEventListener('change', updateMotion));
const motionAllowed = computed(() => s.value.motion && ui.settings.animations && !prefersReducedMotion.value);
const scrubbing = ref<number | null>(null);
const seekValue = computed(() => scrubbing.value ?? player.progress);
function commitSeek(value: number | null) { player.seek(Number(value ?? 0)); scrubbing.value = null; }
function scrollToLine(index: number) {
  const el = lineRefs.value[index];
  const area = scroller.value;
  if (!el || !area) return;
  const scrollTarget = area.getScrollTarget() as HTMLElement;
  const target = Math.max(0, Math.min(scrollTarget.scrollHeight - scrollTarget.clientHeight, el.offsetTop - area.$el.clientHeight * 0.36));
  scrollFollower.move(target, motionAllowed.value && !audio.paused && !audio.seeking);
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
let manualScrolling = false;
onBeforeUnmount(() => { scrollFollower.stop(); clearTimeout(manualScrollTimer); });
watch(scroller, area => { if (!area) scrollFollower.stop(); });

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
const coverUrl = computed(() => coverFailed.value ? player.current?.cover_url || '' : largeCoverUrl(player.current?.cover_url));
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
  else if (nativeFullscreen.value) void exitFullscreen();
  else player.closeLyrics();
}

window.addEventListener("pointerdown", closeHint);
window.addEventListener("wheel", closeHint, { passive: true });
window.addEventListener("keydown", onHintKey);

onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", closeHint);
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
const words = computed(() => lines.value.map((line, i) => lineWords(line, lines.value[i + 1]?.time_ms ?? (player.duration > 0 ? player.duration * 1000 : undefined))));
const firstVocal = computed(() => words.value.find(row => row.some(word => word.text.trim()))?.[0]?.start);
const countdown = computed(() => synced.value ? vocalCountdown(firstVocal.value, clockMs.value) : 0);
const karaoke = computed(
  () => synced.value && player.showLyrics && ui.settings.lyricsHighlight === "karaoke",
);
const effectsLayer = ref<InstanceType<typeof LyricsEffectsLayer> | null>(null);
const wordRefs = shallowReactive(new Map<string, HTMLElement>());
function fxWordId(line: number, word: number) { return `l${line}-w${word}`; }
function setWordRef(element: unknown, line: number, word: number) {
  const id=fxWordId(line,word);
  if (element instanceof HTMLElement) wordRefs.set(id,element); else wordRefs.delete(id);
}
const fxAllowed=computed(()=>fx.enabled && motionAllowed.value && synced.value && player.showLyrics && !player.pendingResume);
const fxTrackKey=computed(()=>`${fx.sourceKey}|${fingerprint(JSON.stringify(fx.document.words))}`);
const fxWords=computed(()=>new Map(fx.document.words.map(word=>[word.id,word])));
const effectFrames=computed<FxFrame[]>(()=>fxAllowed.value?fx.events.flatMap(event=>{
  if (clockMs.value<event.startMs || clockMs.value>=event.startMs+event.durationMs) return [];
  const word=fxWords.value.get(event.wordId),element=wordRefs.get(event.wordId);
  return word && element ? [{event,word,element,fill:Math.max(0,Math.min(1,(clockMs.value-word.startMs)/Math.max(1,word.endMs-word.startMs)))}] : [];
}):[]);
watch(lines,()=>{ wordRefs.clear(); effectsLayer.value?.clear(); },{flush:'pre'});

function syncEffectClock() {
  playbackMs.value = (player.pendingResume ? player.progress : audio.currentTime) * 1000;
  if (audio.paused || audio.seeking) scrollFollower.stop();
  void nextTick(()=>effectsLayer.value?.render());
}
audio.addEventListener('pause',syncEffectClock);audio.addEventListener('seeked',syncEffectClock);
onBeforeUnmount(()=>{audio.removeEventListener('pause',syncEffectClock);audio.removeEventListener('seeked',syncEffectClock)});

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
  () => synced.value && player.showLyrics,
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
  if (synced.value && ms >= 0) player.seek((ms + timingOffset.value) / 1000);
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

function onStageWheel(event: WheelEvent) {
  scrollFollower.stop();
  manualScrolling = true;
  clipBrowsing.value = clipReady.value;
  clearTimeout(manualScrollTimer);
  manualScrollTimer = setTimeout(() => {
    manualScrolling = false;
    clipBrowsing.value = false;
    if (!searchText.value.trim()) scrollToLine(activeIndex.value);
  }, 3000);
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
    if (!searchText.value.trim() && !manualScrolling) scrollToLine(i);
  },
  { flush: 'post' },
);
watch([lines, () => player.showLyrics, () => player.lyricsFullscreen,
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
